import type { TrilingualTrap } from '../data/trilingualTraps';
import { cefrIndex } from './cefr';
import type { CefrLevel } from './types';

export interface LatencyStats {
  meanMs: number;
  sdMs: number;
  cv: number;
  p75Ms: number;
  accessBand: 'direct_l2' | 'mixed' | 'translation_detour';
}

/**
 * Segalowitz & Segalowitz (1993) Coefficient of Variation (CV = SD / Mean).
 * Falling CV separates genuine direct L2 retrieval (~0.14) from translating faster (~0.41).
 */
export function computeLatencyStats(onsetsMs: number[]): LatencyStats {
  const valid = onsetsMs.filter((n) => Number.isFinite(n) && n > 0);
  if (valid.length === 0) {
    return { meanMs: 0, sdMs: 0, cv: 0, p75Ms: 12_000, accessBand: 'mixed' };
  }

  const mean = valid.reduce((s, n) => s + n, 0) / valid.length;
  const variance = valid.reduce((s, n) => s + Math.pow(n - mean, 2), 0) / valid.length;
  const sd = Math.sqrt(variance);
  const cv = mean > 0 ? Math.round((sd / mean) * 100) / 100 : 0;

  const sorted = [...valid].sort((a, b) => a - b);
  const p75Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75));
  const p75Ms = Math.round(sorted[p75Idx]);

  const accessBand: LatencyStats['accessBand'] =
    cv < 0.22 ? 'direct_l2' : cv <= 0.34 ? 'mixed' : 'translation_detour';

  return {
    meanMs: Math.round(mean),
    sdMs: Math.round(sd),
    cv,
    p75Ms,
    accessBand,
  };
}

/**
 * Adaptive p75 timer (never punitive 2-3s panic countdowns; MacIntyre & Gardner, 1994).
 * Anchors to learner's p75 baseline (clamped 8s-22s), stepping down 10% at >= 80% accuracy.
 */
export function computeAdaptiveTimerSec(
  p75Ms: number,
  recentAccuracy: number,
  currentTimerSec?: number,
): number {
  const baseSec = currentTimerSec ?? Math.max(8, Math.min(22, Math.round((p75Ms / 1000) * 1.4)));
  const stepped = recentAccuracy >= 0.8 ? baseSec * 0.9 : baseSec;
  return Math.max(8, Math.min(22, Math.round(stepped)));
}

/**
 * Interleaves contrasting transfer engines (Darija/MSA/French/Co-Interference) for B1+ learners
 * (Nakata & Suzuki, 2019). Keeps gentle blocked grouping for A1/A2.
 */
export function buildInterleavedBurst(
  traps: readonly TrilingualTrap[],
  count = 6,
  learnerCefr: CefrLevel = 'B1',
): TrilingualTrap[] {
  if (traps.length === 0) return [];
  const isAdvancedEnough = cefrIndex(learnerCefr) >= cefrIndex('B1');

  if (!isAdvancedEnough) {
    const counts = new Map<string, number>();
    for (const trap of traps) {
      counts.set(trap.sourceEngine, (counts.get(trap.sourceEngine) ?? 0) + 1);
    }
    return [...traps]
      .sort((a, b) => {
        const diff = (counts.get(b.sourceEngine) ?? 0) - (counts.get(a.sourceEngine) ?? 0);
        return diff !== 0 ? diff : a.sourceEngine.localeCompare(b.sourceEngine);
      })
      .slice(0, Math.min(count, traps.length));
  }

  const buckets = new Map<string, TrilingualTrap[]>();
  for (const trap of traps) {
    const arr = buckets.get(trap.sourceEngine) ?? [];
    arr.push(trap);
    buckets.set(trap.sourceEngine, arr);
  }
  const keys = Array.from(buckets.keys());
  const out: TrilingualTrap[] = [];
  let cursor = 0;

  while (out.length < count && keys.some((k) => (buckets.get(k)?.length ?? 0) > 0)) {
    const key = keys[cursor % keys.length];
    const bucket = buckets.get(key);
    if (bucket && bucket.length > 0) {
      out.push(bucket.shift()!);
    }
    cursor += 1;
  }
  return out;
}
