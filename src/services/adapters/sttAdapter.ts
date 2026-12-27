import { getClientEnv } from '../../config/env';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import { annotatePauseLocations, classifyPauseLocation } from '../../domain/fluency';
import type { PauseEvent, WordTimestamp } from '../../domain/types';
import { getSupabaseClient } from '../../lib/supabase';

export const FILLER_WORDS = new Set([
  'um',
  'uh',
  'er',
  'ah',
  'like',
  'basically',
  'actually',
  'literally',
]);

export const PAUSE_THRESHOLD_MS = PAUSE_EVENT_THRESHOLD_MS;

export interface STTInput {
  audioBlob?: Blob | null;
  audioStoragePath?: string;
  rawTranscriptHint?: string;
  durationMs?: number;
  vadPauses?: PauseEvent[];
}

export interface STTTranscriptResult {
  transcriptText: string;
  words: WordTimestamp[];
  fillerCount: number;
  pauseEvents: PauseEvent[];
  provider: 'edge_whisper' | 'mock_stt';
}

export interface STTAdapter {
  transcribe(input: STTInput): Promise<STTTranscriptResult>;
}

/**
 * Extracts pause events for every inter-word gap >= thresholdMs (default 250ms SLA consensus)
 * and tags each pause as mid_clause (encoding breakdown) or end_clause (planning boundary).
 */
export function extractPauseEvents(
  words: WordTimestamp[],
  thresholdMs = PAUSE_THRESHOLD_MS,
): PauseEvent[] {
  const pauses: PauseEvent[] = [];
  for (let i = 1; i < words.length; i += 1) {
    const prev = words[i - 1];
    const curr = words[i];
    const gap = curr.startMs - prev.endMs;
    if (gap >= thresholdMs) {
      pauses.push({
        startMs: prev.endMs,
        endMs: curr.startMs,
        durationMs: gap,
        beforeWord: prev.word,
        afterWord: curr.word,
        location: classifyPauseLocation(prev.word, curr.word),
        source: 'asr',
      });
    }
  }
  return pauses;
}

/**
 * Prefers waveform VAD pauses when captured on-device (eliminates WhisperX ~110ms edge jitter),
 * enriching them with nearest word boundaries and mid/end-clause location tags.
 */
function mergeVadWithWordBoundaries(
  vadPauses: PauseEvent[] | undefined,
  asrPauses: PauseEvent[],
  words: WordTimestamp[],
): PauseEvent[] {
  if (!vadPauses || vadPauses.length === 0) {
    return annotatePauseLocations(asrPauses);
  }
  return vadPauses.map((pause) => {
    const before = [...words].reverse().find((w) => w.endMs <= pause.startMs + 150);
    const after = words.find((w) => w.startMs >= pause.endMs - 150);
    const beforeWord = pause.beforeWord || before?.word || '';
    const afterWord = pause.afterWord || after?.word || '';
    return {
      ...pause,
      beforeWord,
      afterWord,
      location:
        beforeWord && afterWord
          ? classifyPauseLocation(beforeWord, afterWord)
          : (pause.location ?? 'mid_clause'),
      source: 'vad',
    };
  });
}

export function isFillerToken(word: string): boolean {
  const clean = word.toLowerCase().replace(/[^a-z']/g, '');
  return FILLER_WORDS.has(clean);
}

/**
 * Counts single-word fillers plus multi-word discourse fillers ("you know", "i mean").
 */
export function countFillers(transcript: string): number {
  const lower = transcript.toLowerCase();
  const tokens = lower.split(/\s+/).filter(Boolean);
  let count = 0;
  for (const token of tokens) {
    if (isFillerToken(token)) count += 1;
  }
  const multiWordMatches = lower.match(/\b(you know|i mean|sort of|kind of)\b/g);
  if (multiWordMatches) {
    count += multiWordMatches.length;
  }
  return count;
}

/**
 * Production STT adapter forwarding audio blobs to Supabase Edge Function `stt-transcribe`.
 */
export class EdgeFunctionSTTAdapter implements STTAdapter {
  public async transcribe(input: STTInput): Promise<STTTranscriptResult> {
    const env = getClientEnv();
    const supabase = getSupabaseClient();
    if (!supabase || !env.edgeFunctionBaseUrl || !input.audioStoragePath) {
      throw new Error('Live STT Edge Function requires an uploaded audioStoragePath.');
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Authentication required for STT transcription.');

    const res = await fetch(`${env.edgeFunctionBaseUrl}/stt-transcribe`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        audio_path: input.audioStoragePath,
        language: 'en',
      }),
    });
    if (!res.ok) {
      throw new Error(`STT Edge Function failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      transcriptText: string;
      words: WordTimestamp[];
      filler_count?: number;
      pause_events?: PauseEvent[];
    };
    const asrPauses = json.pause_events ?? extractPauseEvents(json.words);
    const pauseEvents = mergeVadWithWordBoundaries(input.vadPauses, asrPauses, json.words);
    return {
      transcriptText: json.transcriptText,
      words: json.words,
      fillerCount: json.filler_count ?? countFillers(json.transcriptText),
      pauseEvents,
      provider: 'edge_whisper',
    };
  }
}

/**
 * Offline mock STT adapter that strictly preserves filler words and injects
 * realistic word-level timestamps + pause markers (e.g. `...` or `[pause]`).
 */
export class MockSTTAdapter implements STTAdapter {
  public async transcribe(input: STTInput): Promise<STTTranscriptResult> {
    const source =
      input.rawTranscriptHint?.trim() ||
      'Well, um, I think whether we ship Friday depends of the team, ... you know, uh, we still have one checkout bug to fix.';

    const parts = source.split(/\s+/).filter(Boolean);
    const words: WordTimestamp[] = [];
    let cursorMs = 200;

    for (const part of parts) {
      if (part === '...' || part === '[pause]') {
        cursorMs += 1150;
        continue;
      }
      const filler = isFillerToken(part);
      const wordDuration = Math.max(180, Math.min(540, part.length * 52));
      // Inject a natural hesitation gap right after filler words so pause detection triggers realistically.
      const prevWasFiller = words.length > 0 && words[words.length - 1].isFiller;
      if (prevWasFiller && part.endsWith(',')) {
        cursorMs += 820;
      }
      words.push({
        word: part,
        startMs: cursorMs,
        endMs: cursorMs + wordDuration,
        isFiller: filler,
      });
      cursorMs += wordDuration + (filler ? 860 : 120);
    }

    const cleanedTranscript = words.map((w) => w.word).join(' ');
    const asrPauses = extractPauseEvents(words);
    return {
      transcriptText: cleanedTranscript,
      words,
      fillerCount: countFillers(cleanedTranscript),
      pauseEvents: mergeVadWithWordBoundaries(input.vadPauses, asrPauses, words),
      provider: 'mock_stt',
    };
  }
}
