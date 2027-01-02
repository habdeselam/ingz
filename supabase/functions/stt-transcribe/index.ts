import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import { SttRequestSchema } from '../_shared/schemas.ts';

// Mirrors shared contract PAUSE_EVENT_THRESHOLD_MS in src/domain/audio.ts (SLA 250ms consensus).
const PAUSE_THRESHOLD_MS = 250;
const FILLER_SET = new Set(['um', 'uh', 'er', 'ah', 'like', 'basically', 'actually', 'literally']);
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB safety cap
const CLAUSE_STARTERS = new Set([
  'and',
  'but',
  'so',
  'because',
  'although',
  'though',
  'however',
  'while',
  'whereas',
  'since',
  'unless',
  'therefore',
  'meanwhile',
  'instead',
  'then',
]);

function classifyPauseLocation(beforeWord: string, afterWord: string): 'mid_clause' | 'end_clause' {
  const before = beforeWord.trim();
  const afterClean = afterWord.toLowerCase().replace(/[^a-z']/g, '');
  if (/[.!?]["')\]]*$/.test(before)) return 'end_clause';
  if (/[,;:—–]["')\]]*$/.test(before) && CLAUSE_STARTERS.has(afterClean)) return 'end_clause';
  return 'mid_clause';
}

interface WhisperWord {
  word: string;
  start: number;
  end: number;
}

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    const { user, supabase } = await requireAuthenticatedUser(req);

    const rawBody = await readJsonWithLimit(req, 64_000);
    const parsed = SttRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HttpError(400, 'invalid_request', 'STT request failed validation.');
    }

    const audioPath = parsed.data.audio_path;
    const [ownerSegment] = audioPath.split('/');
    // Strict folder ownership guard — users may only transcribe their own recordings.
    if (
      audioPath.includes('..') ||
      audioPath.includes('\\') ||
      audioPath.includes('\0') ||
      ownerSegment !== user.id ||
      !audioPath.startsWith(`${user.id}/`)
    ) {
      throw new HttpError(403, 'forbidden', 'You can only transcribe your own recordings.');
    }

    const sttKey = Deno.env.get('STT_API_KEY');
    if (!sttKey) {
      throw new HttpError(503, 'service_unavailable', 'STT provider is not configured.');
    }

    const { data: audioBlob, error: downloadError } = await supabase.storage
      .from('recordings')
      .download(audioPath);
    if (downloadError || !audioBlob) {
      throw new HttpError(404, 'recording_not_found', 'Recording not found in storage.');
    }

    if (audioBlob.size > MAX_AUDIO_BYTES) {
      throw new HttpError(413, 'audio_too_large', 'Audio file exceeds 10 MB limit.');
    }

    const sttUrl =
      Deno.env.get('STT_API_URL') ?? 'https://api.openai.com/v1/audio/transcriptions';
    const sttModel = Deno.env.get('STT_MODEL') ?? 'whisper-1';

    const form = new FormData();
    form.append('file', audioBlob, audioPath.split('/').pop() ?? 'attempt.mp4');
    form.append('model', sttModel);
    form.append('language', parsed.data.language);
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');
    form.append(
      'prompt',
      'Verbatim transcript preserving filler words such as um, uh, er, like, you know, basically, actually.',
    );

    const upstream = await fetch(sttUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: { Authorization: `Bearer ${sttKey}` },
      body: form,
    });

    if (!upstream.ok) {
      throw new HttpError(502, 'upstream_stt_error', 'Transcription provider failed.');
    }

    const data = (await upstream.json()) as {
      text?: string;
      words?: WhisperWord[];
    };

    const transcriptText = (data.text ?? '').trim();
    const rawWords = Array.isArray(data.words) ? data.words : [];
    const words = rawWords.map((w) => {
      const clean = w.word.toLowerCase().replace(/[^a-z']/g, '');
      return {
        word: w.word,
        startMs: Math.round(w.start * 1000),
        endMs: Math.round(w.end * 1000),
        isFiller: FILLER_SET.has(clean),
      };
    });

    const pauseEvents = [];
    for (let i = 1; i < words.length; i += 1) {
      const gap = words[i].startMs - words[i - 1].endMs;
      if (gap >= PAUSE_THRESHOLD_MS) {
        pauseEvents.push({
          startMs: words[i - 1].endMs,
          endMs: words[i].startMs,
          durationMs: gap,
          beforeWord: words[i - 1].word,
          afterWord: words[i].word,
          location: classifyPauseLocation(words[i - 1].word, words[i].word),
          source: 'asr',
        });
      }
    }

    const multiWordFillers = (transcriptText.toLowerCase().match(/\b(you know|i mean|sort of|kind of)\b/g) ?? []).length;
    const fillerCount = words.filter((w) => w.isFiller).length + multiWordFillers;

    return jsonResponse(
      {
        transcriptText,
        words,
        filler_count: fillerCount,
        pause_events: pauseEvents,
      },
      200,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
