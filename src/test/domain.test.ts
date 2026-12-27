import { beforeEach, describe, expect, it } from 'vitest';
import {
  assessResponseLatency,
  CEFR_ORDER,
  computeDualClipCefr,
  evaluatePromotionDecision,
  scoreToCefr,
  shiftCefr,
} from '../domain/cefr';
import { PlacementResultSchema, RubricResultSchema, YouTubeVideoIdSchema } from '../domain/schemas';
import { sha256Hex } from '../lib/hash';
import { mockDb } from '../lib/mockDb';

describe('Domain models & CEFR helpers', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  it('maps numeric scores across all A1-C2 CEFR bands', () => {
    expect(scoreToCefr(12)).toBe('A1');
    expect(scoreToCefr(35)).toBe('A2');
    expect(scoreToCefr(55)).toBe('B1');
    expect(scoreToCefr(70)).toBe('B2');
    expect(scoreToCefr(82)).toBe('C1');
    expect(scoreToCefr(94)).toBe('C2');
    expect(CEFR_ORDER).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  });

  it('clamps shiftCefr within A1 and C2 bounds', () => {
    expect(shiftCefr('A1', -1)).toBe('A1');
    expect(shiftCefr('C2', 1)).toBe('C2');
    expect(shiftCefr('B1', 1)).toBe('B2');
    expect(shiftCefr('B2', -1)).toBe('B1');
  });

  it('enforces promotion, hold, and demotion rules', () => {
    expect(
      evaluatePromotionDecision('B1', 84, {
        intelligibility: 85,
        fluencyAndPacing: 75,
        naturalPhrasing: 72,
        lexicalGrammarRange: 78,
      }).outcome,
    ).toBe('promoted');

    expect(
      evaluatePromotionDecision('B1', 84, {
        intelligibility: 92,
        fluencyAndPacing: 65,
        naturalPhrasing: 85,
        lexicalGrammarRange: 88,
      }).outcome,
    ).toBe('held');

    // Single exam < 45 holds tier pending confirmation (prevents outlier demotion)
    expect(
      evaluatePromotionDecision('B2', 40, {
        intelligibility: 45,
        fluencyAndPacing: 38,
        naturalPhrasing: 40,
        lexicalGrammarRange: 39,
      }),
    ).toMatchObject({ outcome: 'held', newCefr: 'B2', consecutiveLowRetests: 1 });

    // Second consecutive exam < 45 confirms demotion
    expect(
      evaluatePromotionDecision(
        'B2',
        40,
        {
          intelligibility: 45,
          fluencyAndPacing: 38,
          naturalPhrasing: 40,
          lexicalGrammarRange: 39,
        },
        1,
      ),
    ).toMatchObject({ outcome: 'demoted', newCefr: 'B1', consecutiveLowRetests: 0 });
  });

  it('computes dual clip difficulty using both WPM and slang/idiom density', () => {
    expect(computeDualClipCefr(130, 0.05, 0)).toBe('B1');
    // Moderate WPM + heavy slang/idioms must bump CEFR higher!
    expect(computeDualClipCefr(135, 0.45, 4)).toBe('C1');
    // Fast speech + zero slang still bumps CEFR by WPM
    expect(computeDualClipCefr(190, 0.02, 0)).toBe('C2');
  });

  it('classifies response latency into anti-translation bands', () => {
    expect(assessResponseLatency(900).band).toBe('instinctive');
    expect(assessResponseLatency(2200).band).toBe('translation_drag');
    expect(assessResponseLatency(4200).band).toBe('l1_bottleneck');
  });

  it('validates strict Zod rubric, placement, and YouTube ID contracts', () => {
    expect(YouTubeVideoIdSchema.safeParse('dQw4w9WgXcQ').success).toBe(true);
    expect(YouTubeVideoIdSchema.safeParse('../evil?x=1').success).toBe(false);

    expect(
      RubricResultSchema.safeParse({
        overallScore: 150,
        assignedCefr: 'B2',
        dimensions: {
          intelligibility: 80,
          fluencyAndPacing: 70,
          naturalPhrasing: 65,
          lexicalGrammarRange: 72,
        },
        accentNeutralNote: 'Accent neutral',
        strengths: ['Clear'],
        priorityFixes: ['Articles'],
      }).success,
    ).toBe(false);

    expect(PlacementResultSchema.safeParse({ skills: {} }).success).toBe(false);
  });

  it('initializes demo user with 4 independent skill levels and deterministic hashes', async () => {
    const { profile, skills } = mockDb.ensureDemoUser('Amine', ['technology']);
    expect(profile.displayName).toBe('Amine');
    expect(skills.map((s) => s.skill)).toEqual(['listening', 'speaking', 'thinking', 'writing']);

    const hashA = await sha256Hex('  Hello   World  ');
    const hashB = await sha256Hex('hello world');
    expect(hashA).toBe(hashB);
    expect(hashA.length).toBe(64);
  });
});
