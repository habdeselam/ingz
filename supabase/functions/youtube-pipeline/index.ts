import { createServiceWriteClient } from '../_shared/admin.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import { resolveModelName } from '../_shared/models.ts';
import {
  buildSchemaPromptAppendix,
  ListeningQuestionsOutputSchema,
  stripJsonFences,
  YoutubePipelineRequestSchema,
} from '../_shared/schemas.ts';
import {
  buildTranscriptRequest,
  parseTranscriptSegments,
  type RawSegment,
} from '../_shared/transcript.ts';

interface CandidateMeta {
  videoId: string;
  title: string;
  channelUuid: string | null;
  speakerLabel: string;
  accentRegion: string;
  topicTags: string[];
}

interface ChannelRow {
  id: string;
  channel_id: string;
  title: string;
  topic_tags: string[] | null;
  accent_region: string | null;
}

async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim().toLowerCase().replace(/\s+/g, ' ');
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

function countApproxSyllables(text: string): number {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  let total = 0;
  for (const w of words) {
    const clean = w.replace(/[^a-z]/g, '');
    if (!clean) continue;
    if (clean.length <= 3) {
      total += 1;
      continue;
    }
    const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    total += Math.max(1, (trimmed.match(/[aeiouy]{1,2}/g) ?? []).length);
  }
  return total;
}

function estimateLexicalCoverageEdge(text: string): number {
  const words = text
    .toLowerCase()
    .replace(/[^a-z'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 0.95;
  const shortRatio = words.filter((w) => w.length <= 5).length / words.length;
  return Math.max(0.7, Math.min(0.99, Math.round((0.76 + shortRatio * 0.22) * 1000) / 1000));
}

function extractEdgeReductionWindows(segments: RawSegment[], clipStartSec: number) {
  const patterns: Array<{ regex: RegExp; written: string; hint: string; process: string }> = [
    { regex: /\ba lot of\b/i, written: 'a lot of', hint: 'uh-lo-ɾuv', process: 'Flapping + Weak Form' },
    { regex: /\bgoing to\b/i, written: 'going to', hint: 'gonna /gənə/', process: 'Reduction / Elision' },
    { regex: /\bgot to\b/i, written: 'got to', hint: 'go-ɾa /gɑːɾə/', process: 'Flapping / Reduction' },
    { regex: /\bwould you\b/i, written: 'would you', hint: '/wʊdʒʊ/', process: 'Coalescence' },
    { regex: /\bkind of\b/i, written: 'kind of', hint: 'kinda /kaɪndə/', process: 'Weak Form' },
    { regex: /\bwant to\b/i, written: 'want to', hint: 'wanna /wɒnə/', process: 'Elision / Assimilation' },
  ];
  const out = [];
  for (const seg of segments) {
    if (out.length >= 2) break;
    const match = patterns.find((p) => p.regex.test(seg.text));
    if (!match) continue;
    const startSec = Math.max(clipStartSec, Math.floor(seg.startSec));
    const endSec = Math.min(startSec + 8, Math.max(startSec + 4, Math.ceil(seg.startSec + seg.durationSec)));
    out.push({
      startSec,
      endSec,
      writtenForm: match.written,
      reducedHint: match.hint,
      processLabel: match.process,
      transcriptSnippet: seg.text.trim(),
    });
  }
  return out;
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

    if (!llmApiKey) {
      throw new HttpError(503, 'service_unavailable', 'LLM_API_KEY is not configured.');
    }

    const admin = createServiceWriteClient();
    const interest = parsed.data.interest?.trim().toLowerCase();
    const targetCefr = parsed.data.target_cefr ?? 'B2';
    const candidates: CandidateMeta[] = [];

    if (parsed.data.video_id) {
      let title = 'Real English Clip';
      let speakerLabel = 'Speaker';
      if (youtubeApiKey) {
        const metaRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${encodeURIComponent(parsed.data.video_id)}&key=${youtubeApiKey}`,
        );
        if (metaRes.ok) {
          const metaJson = (await metaRes.json()) as {
            items?: Array<{ snippet?: { title?: string; channelTitle?: string } }>;
          };
          const snippet = metaJson.items?.[0]?.snippet;
          if (snippet?.title) title = snippet.title;
          if (snippet?.channelTitle) speakerLabel = snippet.channelTitle;
        }
      }
      candidates.push({
        videoId: parsed.data.video_id,
        title,
        channelUuid: null,
        speakerLabel,
        accentRegion: 'international',
        topicTags: interest ? [interest] : ['general'],
      });
    } else {
      if (!youtubeApiKey) {
        throw new HttpError(503, 'service_unavailable', 'YOUTUBE_API_KEY is not configured.');
      }

      const { data: channelRows, error: channelError } = await admin
        .from('youtube_channels')
        .select('id, channel_id, title, topic_tags, accent_region')
        .eq('is_active', true);

      if (channelError) {
        console.error('youtube-pipeline:channel_query_failed', channelError.code ?? 'db_error');
      }

      const activeChannels = (channelRows ?? []) as ChannelRow[];
      const requestedIds = parsed.data.channel_ids ?? [];
      let matchedChannel: ChannelRow | undefined;

      if (requestedIds.length > 0) {
        matchedChannel = activeChannels.find((ch) => requestedIds.includes(ch.channel_id));
      } else if (interest) {
        matchedChannel = activeChannels.find((ch) =>
          (ch.topic_tags ?? []).some((tag) => tag.toLowerCase() === interest),
        );
      }
      if (!matchedChannel && activeChannels.length > 0) {
        matchedChannel = activeChannels[Math.floor(Math.random() * activeChannels.length)];
      }

      // Use YouTube Data API v3 strictly for search.list / videos.list metadata only.
      const runSearch = async (channelId?: string) => {
        const params = new URLSearchParams({
          part: 'snippet',
          type: 'video',
          videoEmbeddable: 'true',
          videoCaption: 'closedCaption',
          videoDuration: 'medium',
          maxResults: String(Math.max(parsed.data.max_candidates, 6)),
          q: `${interest ?? 'technology'} English`,
          key: youtubeApiKey,
        });
        if (channelId) {
          params.set('channelId', channelId);
        }
        const searchRes = await fetch(
          `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
        );
        if (!searchRes.ok) {
          console.error('youtube-pipeline:search_failed', searchRes.status);
          throw new HttpError(502, 'upstream_youtube_error', 'YouTube metadata lookup failed.');
        }
        const searchJson = (await searchRes.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: { title?: string; channelTitle?: string };
          }>;
        };
        return (searchJson.items ?? [])
          .filter((item) => Boolean(item.id?.videoId))
          .map((item) => ({
            videoId: item.id!.videoId!,
            title: item.snippet?.title ?? 'Real English Clip',
            channelUuid: channelId && matchedChannel ? matchedChannel.id : null,
            speakerLabel: item.snippet?.channelTitle ?? matchedChannel?.title ?? 'Speaker',
            accentRegion: matchedChannel?.accent_region ?? 'international',
            topicTags:
              matchedChannel?.topic_tags && matchedChannel.topic_tags.length > 0
                ? matchedChannel.topic_tags
                : [interest ?? 'general'],
          }));
      };

      if (matchedChannel) {
        candidates.push(...(await runSearch(matchedChannel.channel_id)));
      }
      if (candidates.length === 0) {
        candidates.push(...(await runSearch()));
      }
      if (candidates.length === 0) {
        throw new HttpError(404, 'no_candidates', 'No embeddable YouTube clips matched.');
      }
    }

    let chosenCandidate: CandidateMeta | null = null;
    let sliced: ReturnType<typeof slice45to90> = null;
    let lastUpstreamFailed = false;

    for (const candidate of candidates) {
      const reqSpec = buildTranscriptRequest(transcriptApiUrl, transcriptApiKey, candidate.videoId);
      const transcriptRes = await fetch(reqSpec.url, { headers: reqSpec.headers });
      if (!transcriptRes.ok) {
        console.error('youtube-pipeline:transcript_failed', transcriptRes.status, candidate.videoId);
        lastUpstreamFailed = true;
        continue;
      }
      const transcriptPayload = (await transcriptRes.json()) as unknown;
      const rawSegments = parseTranscriptSegments(transcriptPayload);
      const maybeSlice = slice45to90(rawSegments);
      if (maybeSlice) {
        chosenCandidate = candidate;
        sliced = maybeSlice;
        break;
      }
    }

    if (!chosenCandidate || !sliced) {
      if (lastUpstreamFailed && candidates.length === 1) {
        throw new HttpError(502, 'upstream_transcript_error', 'Transcript provider failed.');
      }
      throw new HttpError(422, 'invalid_clip_duration', 'Transcript cannot yield a 45-90s clip.');
    }

    const rawWpm = Math.round(
      (sliced.text.split(/\s+/).filter(Boolean).length / sliced.durationSec) * 60,
    );
    const wpm = Math.max(40, Math.min(300, rawWpm));
    const spm = Math.max(
      60,
      Math.min(450, Math.round((countApproxSyllables(sliced.text) / sliced.durationSec) * 60)),
    );
    const lexicalCoverage = estimateLexicalCoverageEdge(sliced.text);
    const reductionWindows = extractEdgeReductionWindows(sliced.segments, sliced.startSec);

    // Run dual WPM + slang/idiom density check & implicit-meaning Q generation on FAST_MODEL.
    const fastModel = resolveModelName('FAST_MODEL');
    const llmBaseUrl = (Deno.env.get('LLM_BASE_URL') ?? 'https://api.openai.com/v1').replace(
      /\/+$/,
      '',
    );
    const baseSystemPrompt = [
      'Assess BOTH WPM and slang/idiom density to assign verifiedCefr (A1-C2), and generate 2-5 implicit-meaning listening questions plus summaryPrompt.',
      buildSchemaPromptAppendix('listening_questions'),
    ].join('\n\n');

    let validatedOutput: ReturnType<typeof ListeningQuestionsOutputSchema.safeParse> | null =
      null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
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
                attempt === 0
                  ? baseSystemPrompt
                  : `${baseSystemPrompt} Previous output failed JSON schema validation. Emit strict valid JSON only.`,
            },
            {
              role: 'user',
              content: JSON.stringify({
                videoId: chosenCandidate.videoId,
                title: chosenCandidate.title,
                wpm,
                durationSec: sliced.durationSec,
                transcriptText: sliced.text,
              }),
            },
          ],
        }),
      });

      if (!llmRes.ok) {
        console.error('youtube-pipeline:llm_failed', llmRes.status);
        throw new HttpError(502, 'upstream_llm_error', 'Clip difficulty verification failed.');
      }

      const llmJson = (await llmRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = llmJson.choices?.[0]?.message?.content ?? '';
      let parsedOutput: unknown;
      try {
        parsedOutput = JSON.parse(stripJsonFences(rawContent));
      } catch {
        console.error('youtube-pipeline:llm_json_parse_failed', attempt);
        continue;
      }

      if (parsedOutput && typeof parsedOutput === 'object') {
        const obj = parsedOutput as { difficultyVerification?: Record<string, unknown> };
        if (obj.difficultyVerification && typeof obj.difficultyVerification === 'object') {
          obj.difficultyVerification.wpm = wpm;
          obj.difficultyVerification.idiomCount = Math.max(
            0,
            Math.round(Number(obj.difficultyVerification.idiomCount ?? 0)),
          );
        }
      }

      const check = ListeningQuestionsOutputSchema.safeParse(parsedOutput);
      if (check.success) {
        validatedOutput = check;
        break;
      }
      console.error(
        'youtube-pipeline:llm_schema_failed',
        check.error.issues.map((i) => i.path.join('.')).join(','),
      );
    }

    if (!validatedOutput || !validatedOutput.success) {
      throw new HttpError(
        502,
        'invalid_llm_output',
        'Clip verification output failed schema validation.',
      );
    }

    const difficulty = validatedOutput.data.difficultyVerification;
    const contentHash = await sha256Hex(
      `clip:${chosenCandidate.videoId}:${sliced.startSec}:${sliced.endSec}:${difficulty.verifiedCefr}`,
    );
    const cacheHash = await sha256Hex(
      `lq:${chosenCandidate.videoId}:${sliced.startSec}:${sliced.endSec}:${difficulty.verifiedCefr}:${targetCefr}`,
    );

    // Do NOT pass generated column `duration_sec` on insert/upsert.
    const { data: clipRow, error: clipError } = await admin
      .from('listening_clips')
      .upsert(
        {
          channel_id: chosenCandidate.channelUuid,
          youtube_video_id: chosenCandidate.videoId,
          title: chosenCandidate.title,
          speaker_label: chosenCandidate.speakerLabel,
          accent_region: chosenCandidate.accentRegion,
          start_sec: sliced.startSec,
          end_sec: sliced.endSec,
          transcript_text: sliced.text,
          transcript_segments: sliced.segments,
          transcript_source: 'third_party_api',
          wpm,
          spm,
          lexical_coverage: lexicalCoverage,
          speaker_count: 1,
          reduction_windows: reductionWindows,
          slang_density_score: difficulty.slangDensityScore,
          idiom_count: difficulty.idiomCount,
          verified_cefr: difficulty.verifiedCefr,
          topic_tags: chosenCandidate.topicTags,
          content_hash: contentHash,
        },
        { onConflict: 'content_hash' },
      )
      .select('*')
      .single();

    if (clipError || !clipRow) {
      console.error('youtube-pipeline:clip_upsert_failed', clipError?.code ?? 'no_row');
      throw new HttpError(502, 'storage_write_failed', 'Failed to persist listening clip.');
    }

    const { data: qRow, error: qError } = await admin
      .from('listening_questions')
      .upsert(
        {
          clip_id: clipRow.id as string,
          target_cefr: targetCefr,
          cache_hash: cacheHash,
          questions_json: validatedOutput.data.questions,
          summary_prompt: validatedOutput.data.summaryPrompt,
          model_used: fastModel,
        },
        { onConflict: 'cache_hash' },
      )
      .select('*')
      .single();

    if (qError || !qRow) {
      console.error('youtube-pipeline:questions_upsert_failed', qError?.code ?? 'no_row');
      throw new HttpError(502, 'storage_write_failed', 'Failed to persist listening questions.');
    }

    const clip = {
      id: clipRow.id as string,
      youtubeVideoId: clipRow.youtube_video_id as string,
      title: clipRow.title as string,
      speakerLabel: clipRow.speaker_label as string,
      accentRegion: clipRow.accent_region as string,
      startSec: Number(clipRow.start_sec),
      endSec: Number(clipRow.end_sec),
      durationSec: Number(clipRow.duration_sec),
      transcriptText: clipRow.transcript_text as string,
      transcriptSegments: (clipRow.transcript_segments as RawSegment[]) ?? sliced.segments,
      transcriptSource: clipRow.transcript_source as 'third_party_api',
      wpm: Number(clipRow.wpm),
      spm: clipRow.spm !== null && clipRow.spm !== undefined ? Number(clipRow.spm) : spm,
      lexicalCoverage:
        clipRow.lexical_coverage !== null && clipRow.lexical_coverage !== undefined
          ? Number(clipRow.lexical_coverage)
          : lexicalCoverage,
      speakerCount: Number(clipRow.speaker_count ?? 1),
      reductionWindows:
        (clipRow.reduction_windows as typeof reductionWindows | undefined) ?? reductionWindows,
      slangDensityScore: Number(clipRow.slang_density_score),
      idiomCount: Number(clipRow.idiom_count),
      verifiedCefr: clipRow.verified_cefr as string,
      topicTags: (clipRow.topic_tags as string[]) ?? chosenCandidate.topicTags,
      contentHash: clipRow.content_hash as string,
    };

    const questionSet = {
      id: qRow.id as string,
      clipId: qRow.clip_id as string,
      targetCefr: qRow.target_cefr as string,
      cacheHash: qRow.cache_hash as string,
      questions: validatedOutput.data.questions,
      summaryPrompt: validatedOutput.data.summaryPrompt,
      modelUsed: fastModel,
    };

    return jsonResponse(
      {
        clip,
        questionSet,
        videoId: chosenCandidate.videoId,
        title: chosenCandidate.title,
        startSec: sliced.startSec,
        endSec: sliced.endSec,
        durationSec: sliced.durationSec,
        wpm,
        transcriptText: sliced.text,
        segments: sliced.segments,
        ...validatedOutput.data,
        modelUsed: fastModel,
      },
      200,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
