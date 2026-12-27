import type {
  CefrLevel,
  CefrPlusLevel,
  LatencyAssessment,
  RubricDimensions,
  SkillLevel,
  SkillType,
} from './types';
import { countTextSyllables } from './fluency';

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

/**
 * Derives CEFR Plus-Levels (A2.1-B2.2) without breaking the core 6-value Postgres enum.
 */
export function formatCefrPlusLevel(cefr: CefrLevel, numericScore: number): CefrPlusLevel {
  if (cefr === 'A2') return numericScore >= 39 ? 'A2.2' : 'A2.1';
  if (cefr === 'B1') return numericScore >= 56 ? 'B1.2' : 'B1.1';
  if (cefr === 'B2') return numericScore >= 71 ? 'B2.2' : 'B2.1';
  return cefr;
}

/**
 * Readiness-gated level-up exam eligibility:
 * Requires >= retestThreshold sessions AND trailing formative average >= 75.
 */
export function isRetestReady(skill: SkillLevel): boolean {
  const trailingAvg = skill.trailingAvgScore ?? skill.numericScore;
  return skill.sessionsSinceRetest >= skill.retestThreshold && trailingAvg >= 75;
}

export interface PromotionDecision {
  outcome: 'promoted' | 'held' | 'demoted';
  previousCefr: CefrLevel;
  newCefr: CefrLevel;
  consecutiveLowRetests: number;
  rationale: string;
}

/**
 * Promotion requires overall score >= 80 AND every analytic sub-score >= 70.
 * Demotion requires overall score < 45 on 2 consecutive exams (prevents outlier demotion).
 */
export function evaluatePromotionDecision(
  currentCefr: CefrLevel,
  overallScore: number,
  dimensions: RubricDimensions,
  previousConsecutiveLow = 0,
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
      consecutiveLowRetests: 0,
      rationale:
        newCefr === currentCefr
          ? 'Already at C2 ceiling with mastery-level consistency.'
          : 'Scored >= 80 overall with every sub-skill >= 70.',
    };
  }

  if (overallScore < 45) {
    const nextLowCount = previousConsecutiveLow + 1;
    if (nextLowCount < 2) {
      return {
        outcome: 'held',
        previousCefr: currentCefr,
        newCefr: currentCefr,
        consecutiveLowRetests: nextLowCount,
        rationale:
          'Single exam below 45 logged — holding current tier pending a second consecutive confirmation exam.',
      };
    }
    const newCefr = shiftCefr(currentCefr, -1);
    return {
      outcome: newCefr === currentCefr ? 'held' : 'demoted',
      previousCefr: currentCefr,
      newCefr,
      consecutiveLowRetests: 0,
      rationale:
        newCefr === currentCefr
          ? 'Already at A1 baseline.'
          : 'Two consecutive exams scored below 45; recalibrated one tier lower for better input.',
    };
  }

  return {
    outcome: 'held',
    previousCefr: currentCefr,
    newCefr: currentCefr,
    consecutiveLowRetests: 0,
    rationale:
      'Solid progress; keep drilling weak dimensions to clear promotion threshold (80+ / 70+ sub-scores).',
  };
}

const CORE_HIGH_FREQ_WORDS = new Set([
  'the',
  'be',
  'to',
  'of',
  'and',
  'a',
  'in',
  'that',
  'have',
  'i',
  'it',
  'for',
  'not',
  'on',
  'with',
  'he',
  'as',
  'you',
  'do',
  'at',
  'this',
  'but',
  'his',
  'by',
  'from',
  'they',
  'we',
  'say',
  'her',
  'she',
  'or',
  'an',
  'will',
  'my',
  'one',
  'all',
  'would',
  'there',
  'their',
  'what',
  'so',
  'up',
  'out',
  'if',
  'about',
  'who',
  'get',
  'which',
  'go',
  'me',
  'when',
  'make',
  'can',
  'like',
  'time',
  'no',
  'just',
  'know',
  'take',
  'people',
  'into',
  'year',
  'your',
  'good',
  'some',
  'could',
  'them',
  'see',
  'other',
  'than',
  'then',
  'now',
  'look',
  'only',
  'come',
  'its',
  'over',
  'think',
  'also',
  'back',
  'after',
  'use',
  'two',
  'how',
  'our',
  'work',
  'first',
  'well',
  'way',
  'even',
  'new',
  'want',
  'because',
  'any',
  'these',
  'give',
  'day',
  'most',
  'us',
  'is',
  'are',
  'was',
  'were',
  'been',
  'has',
  'had',
  'more',
  'very',
  'need',
  'should',
  'team',
  'ship',
  'launch',
  'build',
  'fast',
  'real',
  'start',
  'stop',
  'right',
  'thing',
  'things',
  'make',
  'keep',
  'talk',
  'mean',
  'why',
  'here',
  'still',
  'down',
  'long',
  'same',
  'point',
  'sure',
  'help',
  'move',
  'turn',
  'hard',
  'easy',
  'high',
  'low',
  'next',
  'last',
  'much',
  'many',
  'where',
  'before',
  'again',
  'feel',
  'try',
  'call',
  'own',
  'put',
  'tell',
  'ask',
  'let',
  'run',
  'set',
  'too',
  'really',
  'always',
  'never',
  'every',
  'maybe',
  'problem',
  'change',
  'better',
  'small',
  'great',
  'big',
  'clear',
  'simple',
]);

export function estimateSyllablesPerMinute(text: string, durationSec: number): number {
  if (durationSec <= 0) return 0;
  return Math.max(60, Math.min(450, Math.round((countTextSyllables(text) / durationSec) * 60)));
}

export function estimateLexicalCoverage(text: string): number {
  const words = text
    .toLowerCase()
    .replace(/[^a-z'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 0.95;
  const known = words.filter((w) => CORE_HIGH_FREQ_WORDS.has(w) || w.length <= 5).length;
  const raw = 0.72 + (known / words.length) * 0.26;
  return Math.max(0.7, Math.min(0.99, Math.round(raw * 1000) / 1000));
}

export function computeSyntacticSubordinationRate(text: string): number {
  const sentences = Math.max(1, text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length);
  const subordinators = (
    text.match(/\b(although|though|whereas|while|because|unless|which|whose|whether|since)\b/gi) ??
    []
  ).length;
  return Math.round((subordinators / sentences) * 100) / 100;
}

export function computeUpgradedClipCefr(params: {
  wpm: number;
  spm: number;
  lexicalCoverage: number;
  slangDensityScore: number;
  idiomCount: number;
  speakerCount?: number;
  subordinationRate?: number;
}): CefrLevel {
  const base = computeDualClipCefr(params.wpm, params.slangDensityScore, params.idiomCount);
  let idx = cefrIndex(base);
  if (params.spm >= 260) idx = Math.max(idx, cefrIndex('C1'));
  else if (params.spm >= 225) idx = Math.max(idx, cefrIndex('B2'));
  if (params.lexicalCoverage < 0.88) idx = Math.min(CEFR_ORDER.length - 1, idx + 1);
  if ((params.speakerCount ?? 1) >= 2 && (params.subordinationRate ?? 0) >= 0.6) {
    idx = Math.min(CEFR_ORDER.length - 1, idx + 1);
  }
  return CEFR_ORDER[idx];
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
