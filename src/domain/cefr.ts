import type { CefrLevel, LatencyAssessment, RubricDimensions, SkillType } from './types';

export const CEFR_ORDER: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const SKILL_LABELS: Record<SkillType, string> = {
  listening: 'Listening',
  speaking: 'Speaking',
  thinking: 'Thinking',
  writing: 'Writing',
};

export const CEFR_DESCRIPTIONS: Record<CefrLevel, string> = {
  A1: 'Breakthrough',
  A2: 'Waystage',
  B1: 'Threshold',
  B2: 'Vantage',
  C1: 'Effective',
  C2: 'Mastery',
};

export function cefrIndex(level: CefrLevel): number {
  return CEFR_ORDER.indexOf(level);
}

export function scoreToCefr(score: number): CefrLevel {
  const clamped = Math.max(0, Math.min(100, score));
  if (clamped >= 90) return 'C2';
  if (clamped >= 78) return 'C1';
  if (clamped >= 64) return 'B2';
  if (clamped >= 48) return 'B1';
  if (clamped >= 30) return 'A2';
  return 'A1';
}

export function cefrToMinScore(level: CefrLevel): number {
  switch (level) {
    case 'C2':
      return 90;
    case 'C1':
      return 78;
    case 'B2':
      return 64;
    case 'B1':
      return 48;
    case 'A2':
      return 30;
    case 'A1':
      return 0;
  }
}

export function shiftCefr(level: CefrLevel, delta: -1 | 0 | 1): CefrLevel {
  const next = Math.max(0, Math.min(CEFR_ORDER.length - 1, cefrIndex(level) + delta));
  return CEFR_ORDER[next];
}

export interface PromotionDecision {
  outcome: 'promoted' | 'held' | 'demoted';
  previousCefr: CefrLevel;
  newCefr: CefrLevel;
  rationale: string;
}

/**
 * Promotion requires overall score >= 80 AND every analytic sub-score >= 70.
 * Demotion triggers only if overall score < 45.
 */
export function evaluatePromotionDecision(
  currentCefr: CefrLevel,
  overallScore: number,
  dimensions: RubricDimensions,
): PromotionDecision {
  const subScores = [
    dimensions.intelligibility,
    dimensions.fluencyAndPacing,
    dimensions.naturalPhrasing,
    dimensions.lexicalGrammarRange,
  ];
  const allSubsAbove70 = subScores.every((value) => value >= 70);

  if (overallScore >= 80 && allSubsAbove70) {
    const newCefr = shiftCefr(currentCefr, 1);
    return {
      outcome: newCefr === currentCefr ? 'held' : 'promoted',
      previousCefr: currentCefr,
      newCefr,
      rationale:
        newCefr === currentCefr
          ? 'Already at C2 ceiling with mastery-level consistency.'
          : 'Scored >= 80 overall with every sub-skill >= 70.',
    };
  }

  if (overallScore < 45) {
    const newCefr = shiftCefr(currentCefr, -1);
    return {
      outcome: newCefr === currentCefr ? 'held' : 'demoted',
      previousCefr: currentCefr,
      newCefr,
      rationale:
        newCefr === currentCefr
          ? 'Already at A1 baseline.'
          : 'Overall score dropped below 45; recalibrated one tier lower for better input.',
    };
  }

  return {
    outcome: 'held',
    previousCefr: currentCefr,
    newCefr: currentCefr,
    rationale:
      'Solid progress; keep drilling weak dimensions to clear promotion threshold (80+ / 70+ sub-scores).',
  };
}

export function wpmToBaseCefr(wpm: number): CefrLevel {
  if (wpm >= 185) return 'C2';
  if (wpm >= 165) return 'C1';
  if (wpm >= 145) return 'B2';
  if (wpm >= 120) return 'B1';
  if (wpm >= 95) return 'A2';
  return 'A1';
}

export function slangProfileToCefr(slangDensityScore: number, idiomCount: number): CefrLevel {
  const composite = slangDensityScore * 100 + idiomCount * 8;
  if (composite >= 85) return 'C2';
  if (composite >= 58) return 'C1';
  if (composite >= 36) return 'B2';
  if (composite >= 18) return 'B1';
  if (composite >= 8) return 'A2';
  return 'A1';
}

/**
 * Auto-verifies clip difficulty using BOTH WPM AND slang/idiom density.
 * Takes the harder (higher) CEFR signal so learners are never blindsided by
 * moderate-speed clips packed with idioms or fast clear speech.
 */
export function computeDualClipCefr(
  wpm: number,
  slangDensityScore: number,
  idiomCount: number,
): CefrLevel {
  const wpmTier = wpmToBaseCefr(wpm);
  const slangTier = slangProfileToCefr(slangDensityScore, idiomCount);
  return cefrIndex(slangTier) > cefrIndex(wpmTier) ? slangTier : wpmTier;
}

export function assessResponseLatency(latencyMs: number): LatencyAssessment {
  if (latencyMs < 1500) {
    return {
      band: 'instinctive',
      label: `Instinctive start (${(latencyMs / 1000).toFixed(1)}s)`,
      coachingTip: 'Direct English reflex — no noticeable L1 translation pause.',
    };
  }
  if (latencyMs <= 3500) {
    return {
      band: 'translation_drag',
      label: `Slight translation drag (${(latencyMs / 1000).toFixed(1)}s)`,
      coachingTip: 'Open immediately with a short anchor phrase within 1.5s to stay in English.',
    };
  }
  return {
    band: 'l1_bottleneck',
    label: `Translation bottleneck (${(latencyMs / 1000).toFixed(1)}s)`,
    coachingTip:
      'You likely composed in Arabic/Darja/French first. Simplify the first clause and react fast.',
  };
}
