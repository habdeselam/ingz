import type { FluencyMetrics, PauseEvent, PauseLocation, WordTimestamp } from './types';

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

/**
 * Lightweight English syllable counter for temporal fluency telemetry (SPM, AR, MLR).
 */
export function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;

  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function countTextSyllables(text: string): number {
  const tokens = text.split(/\s+/).filter(Boolean);
  return tokens.reduce((sum, token) => sum + countSyllables(token), 0);
}

/**
 * Classifies silent pauses into:
 * - `end_clause`: clause boundary planning pause (Band 8-9 acceptable)
 * - `mid_clause`: internal encoding breakdown (r = -0.745 with perceived fluency)
 */
export function classifyPauseLocation(beforeWord: string, afterWord: string): PauseLocation {
  const before = beforeWord.trim();
  const afterClean = afterWord.toLowerCase().replace(/[^a-z']/g, '');

  if (/[.!?]["')\]]*$/.test(before)) {
    return 'end_clause';
  }
  if (/[,;:—–]["')\]]*$/.test(before) && CLAUSE_STARTERS.has(afterClean)) {
    return 'end_clause';
  }
  return 'mid_clause';
}

export function annotatePauseLocations(pauses: PauseEvent[]): PauseEvent[] {
  return pauses.map((pause) => ({
    ...pause,
    location: pause.location ?? classifyPauseLocation(pause.beforeWord, pause.afterWord),
  }));
}

/**
 * Computes SLA temporal fluency metrics respecting the B2-C1 speed plateau
 * (separating mid-clause hesitation rate from end-clause planning pauses).
 */
export function computeFluencyMetrics(params: {
  transcriptText: string;
  words?: WordTimestamp[];
  pauseEvents: PauseEvent[];
  durationMs: number;
  fillerCount: number;
}): FluencyMetrics {
  const annotated = annotatePauseLocations(params.pauseEvents);
  const totalMs = Math.max(1000, params.durationMs);
  const totalMinutes = totalMs / 60_000;

  const totalPauseMs = Math.min(
    totalMs * 0.85,
    annotated.reduce((sum, p) => sum + Math.max(0, p.durationMs), 0),
  );
  const speakingMs = Math.max(400, totalMs - totalPauseMs);
  const speakingMinutes = speakingMs / 60_000;

  const syllables =
    params.words && params.words.length > 0
      ? params.words.reduce((sum, w) => sum + countSyllables(w.word), 0)
      : countTextSyllables(params.transcriptText);

  const midClausePauseCount = annotated.filter((p) => p.location === 'mid_clause').length;
  const endClausePauseCount = annotated.filter((p) => p.location === 'end_clause').length;

  const speechRateSpm = Math.round(syllables / totalMinutes);
  const articulationRateSpm = Math.round(syllables / speakingMinutes);
  const runs = annotated.length + 1;
  const meanLengthOfRun = Math.round((syllables / runs) * 10) / 10;
  const phonationTimeRatio = Math.max(
    0,
    Math.min(1, Math.round((speakingMs / totalMs) * 100) / 100),
  );
  const midClausePauseRatePerMin = Math.round((midClausePauseCount / totalMinutes) * 10) / 10;
  const fillerRatePerMin = Math.round((params.fillerCount / totalMinutes) * 10) / 10;

  return {
    speechRateSpm,
    articulationRateSpm,
    meanLengthOfRun,
    phonationTimeRatio,
    midClausePauseCount,
    endClausePauseCount,
    midClausePauseRatePerMin,
    fillerRatePerMin,
  };
}
