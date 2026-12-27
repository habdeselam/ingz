import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import { resolveModelName } from '../_shared/models.ts';
import {
  ListeningQuestionsOutputSchema,
  YoutubePipelineRequestSchema,
} from '../_shared/schemas.ts';

interface RawSegment {
  text: string;
  startSec: number;
  durationSec: number;
}

function slice45to90(segments: RawSegment[]): {
  startSec: number;
  endSec: number;
  durationSec: number;
  segments: RawSegment[];
  text: string;
} | null {
  if (segments.length === 0) return null;
  const startSec = Math.floor(segments[0].startSec);
  const selected: RawSegment[] = [];
  let endSec = startSec;

  for (const seg of segments) {
    const segEnd = Math.ceil(seg.startSec + seg.durationSec);
    const dur = segEnd - startSec;
    if (dur > 90 && selected.length > 0) break;
    if (dur <= 90) {
      selected.push(seg);
      endSec = segEnd;
    }
    if (dur >= 60) break;
  }

  const finalEnd = Math.min(endSec, startSec + 90);
  const durationSec = finalEnd - startSec;
  if (durationSec < 45 || durationSec > 90) return null;

  return {
    startSec,
    endSec: finalEnd,
    durationSec,
    segments: selected,
    text: selected.map((s) => s.text.trim()).join(' '),
  };
}

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    await requireAuthenticatedUser(req);

    const rawBody = await readJsonWithLimit(req, 32_000);
    const parsed = YoutubePipelineRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HttpError(400, 'invalid_request', 'YouTube pipeline request failed validation.');
    }

    const transcriptApiUrl = Deno.env.get('TRANSCRIPT_API_URL');
    const transcriptApiKey = Deno.env.get('TRANSCRIPT_API_KEY');
    const youtubeApiKey = Deno.env.get('YOUTUBE_API_KEY');
    const llmApiKey = Deno.env.get('LLM_API_KEY');

    if (!transcriptApiUrl || !transcriptApiKey) {
      throw new HttpError(
        503,
        'service_unavailable',
        'Pluggable transcript provider secrets are not configured.',
      );
    }

    let videoId = parsed.data.video_id;
    let videoTitle = 'Real English Clip';

    // Use YouTube Data API v3 strictly for search.list / videos.list metadata only.
    if (!videoId) {
      if (!youtubeApiKey) {
        throw new HttpError(503, 'service_unavailable', 'YOUTUBE_API_KEY is not configured.');
      }
      const query = encodeURIComponent(
        `${parsed.data.interest ?? 'technology'} English interview`,
      );
      const searchRes = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=${parsed.data.max_candidates}&q=${query}&key=${youtubeApiKey}`,
      );
      if (!searchRes.ok) {
        throw new HttpError(502, 'upstream_youtube_error', 'YouTube metadata lookup failed.');
      }
      const searchJson = (await searchRes.json()) as {
        items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string } }>;
      };
      const first = searchJson.items?.find((item) => Boolean(item.id?.videoId));
      videoId = first?.id?.videoId;
      videoTitle = first?.snippet?.title ?? videoTitle;
      if (!videoId) {
        throw new HttpError(404, 'no_candidates', 'No embeddable YouTube clips matched.');
      }
    }

    // Fetch public transcript via pluggable third-party transcript API.
    const transcriptRes = await fetch(
      `${transcriptApiUrl}?videoId=${encodeURIComponent(videoId)}`,
      {
        headers: { Authorization: `Bearer ${transcriptApiKey}` },
      },
    );
    if (!transcriptRes.ok) {
      throw new HttpError(502, 'upstream_transcript_error', 'Transcript provider failed.');
    }

    const transcriptPayload = (await transcriptRes.json()) as { segments?: RawSegment[] };
    const sliced = slice45to90(transcriptPayload.segments ?? []);
    if (!sliced) {
      throw new HttpError(422, 'invalid_clip_duration', 'Transcript cannot yield a 45-90s clip.');
    }

    const wordCount = sliced.text.split(/\s+/).filter(Boolean).length;
    const wpm = Math.round((wordCount / sliced.durationSec) * 60);

    if (!llmApiKey) {
      throw new HttpError(503, 'service_unavailable', 'LLM_API_KEY is not configured.');
    }

    // Run dual WPM + slang/idiom density check & implicit-meaning Q generation on FAST_MODEL.
    const fastModel = resolveModelName('FAST_MODEL');
    const llmBaseUrl = Deno.env.get('LLM_BASE_URL') ?? 'https://api.openai.com/v1';
    const llmRes = await fetch(`${llmBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${llmApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: fastModel,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Assess BOTH WPM and slang/idiom density to assign verifiedCefr (A1-C2), and generate 2-5 implicit-meaning listening questions plus summaryPrompt. Return strict JSON matching ListeningQuestionsOutputSchema.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              videoId,
              title: videoTitle,
              wpm,
              durationSec: sliced.durationSec,
              transcriptText: sliced.text,
            }),
          },
        ],
      }),
    });

    if (!llmRes.ok) {
      throw new HttpError(502, 'upstream_llm_error', 'Clip difficulty verification failed.');
    }

    const llmJson = (await llmRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = llmJson.choices?.[0]?.message?.content ?? '';
    let parsedOutput: unknown;
    try {
      parsedOutput = JSON.parse(rawContent);
    } catch {
      throw new HttpError(502, 'invalid_llm_output', 'Clip verification returned malformed JSON.');
    }

    const validated = ListeningQuestionsOutputSchema.safeParse(parsedOutput);
    if (!validated.success) {
      throw new HttpError(
        502,
        'invalid_llm_output',
        'Clip verification output failed schema validation.',
      );
    }

    return jsonResponse(
      {
        videoId,
        title: videoTitle,
        startSec: sliced.startSec,
        endSec: sliced.endSec,
        durationSec: sliced.durationSec,
        wpm,
        transcriptText: sliced.text,
        segments: sliced.segments,
        ...validated.data,
        modelUsed: fastModel,
      },
      200,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
