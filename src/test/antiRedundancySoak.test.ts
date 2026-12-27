import { beforeEach, describe, expect, it } from 'vitest';
import { mockDb } from '../lib/mockDb';
import { AdaptiveEngineService, SIMILARITY_THRESHOLD } from '../services/adaptiveEngineService';
import {
  cosineSimilarity,
  DeterministicLocalEmbeddingAdapter,
} from '../services/adapters/embeddingAdapter';
import { MockLLMAdapter } from '../services/adapters/llmAdapter';
import { AIGradingService } from '../services/aiGradingService';

describe('Sprint 6 — 30-Day Anti-Redundancy Soak Test & Periodic Level-Up Retests', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  it('produces high cosine similarity for near-duplicates and low for distinct topics', async () => {
    const embedder = new DeterministicLocalEmbeddingAdapter();
    const v1 = await embedder.embed(
      'shipping deadlines hidden bottleneck calm corridor voice note',
    );
    const v2 = await embedder.embed(
      'shipping deadlines hidden bottleneck calm corridor voice note',
    );
    const v3 = await embedder.embed(
      'coastal erosion defense ethical compromise skeptical interview',
    );

    expect(cosineSimilarity(v1, v2)).toBeCloseTo(1, 5);
    expect(cosineSimilarity(v1, v3)).toBeLessThan(SIMILARITY_THRESHOLD);
  });

  it('runs a 30-day synthetic soak test (120 items) with 0 exact dupes and 0 pairs >= 0.85', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine', ['technology', 'design', 'science']);
    const engine = new AdaptiveEngineService();

    // Seed an active mistake so daily plans naturally target weak spots
    await engine.recordMistakes(profile.id, 'writing', [
      {
        patternCode: 'prep_depend_of',
        skill: 'writing',
        category: 'preposition_transfer',
        label: "Use 'depend on'",
        l1Transfer: 'french',
        badExample: 'depends of',
        goodExample: 'depends on',
        explanation: "Transfers from French 'dépendre de'.",
      },
    ]);

    const seenKeys = new Set<string>();
    const dueRetestDays: number[] = [];

    for (let day = 1; day <= 30; day += 1) {
      const plan = await engine.buildDailySession(profile.id, { dayIndex: day });
      expect(plan.items).toHaveLength(4);
      expect(plan.targetedMistakeCodes).toContain('prep_depend_of');

      for (const item of plan.items) {
        expect(seenKeys.has(item.itemKey)).toBe(false);
        seenKeys.add(item.itemKey);
        mockDb.recordSkillSessionCompletion(profile.id, item.skill, 74);
      }

      const due = await engine.getDueRetests(profile.id);
      if (due.length > 0) {
        dueRetestDays.push(day);
        for (const row of due) {
          const outcome = await engine.runLevelUpRetest(profile.id, row.skill, {
            transcriptOrText:
              'We evaluated both the short-term launch friction and the long-term reliability trade-off, then shipped a clean reversible fix with measurable outcomes.',
          });
          expect(outcome.updatedSkill.sessionsSinceRetest).toBe(0);
        }
      }
    }

    // 30 days × 4 skills = 120 unique items
    expect(seenKeys.size).toBe(120);
    // Threshold = 12 -> triggers automatically on day 12 and day 24
    expect(dueRetestDays).toEqual([12, 24]);

    // Exhaustive pairwise cosine check per skill confirms ZERO near-duplicate pairs >= 0.85
    for (const skill of ['listening', 'speaking', 'thinking', 'writing'] as const) {
      const items = mockDb.getSeenItems(profile.id, skill);
      expect(items).toHaveLength(30);
      for (let i = 0; i < items.length; i += 1) {
        for (let j = i + 1; j < items.length; j += 1) {
          const sim = cosineSimilarity(items[i].embedding, items[j].embedding);
          expect(sim).toBeLessThan(SIMILARITY_THRESHOLD);
        }
      }
    }
  });

  it('applies level-up promotion, hold, and demotion rules with counter reset to 0', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    mockDb.recordSkillSessionCompletion(profile.id, 'speaking', 70);

    // Promotion case (overall >= 80 & all sub-scores >= 70)
    const promoteLlm = new MockLLMAdapter([
      JSON.stringify({
        rubric: {
          overallScore: 86,
          assignedCefr: 'C1',
          dimensions: {
            intelligibility: 90,
            fluencyAndPacing: 82,
            naturalPhrasing: 85,
            lexicalGrammarRange: 87,
          },
          accentNeutralNote: 'Accent neutral.',
          strengths: ['Fluid reasoning'],
          priorityFixes: ['Keep refining nuance'],
        },
        nativeRewrite: 'Strong crisp response.',
        highlightedSpans: [],
        detectedMistakes: [],
      }),
    ]);

    const promoteEngine = new AdaptiveEngineService({
      grading: new AIGradingService(promoteLlm),
    });
    const promoted = await promoteEngine.runLevelUpRetest(profile.id, 'speaking', {
      transcriptOrText: 'Fluent sample',
    });
    expect(promoted.decision.outcome).toBe('promoted');
    expect(promoted.updatedSkill.cefrLevel).toBe('B2');
    expect(promoted.updatedSkill.sessionsSinceRetest).toBe(0);

    // Demotion case (overall < 45)
    const demoteLlm = new MockLLMAdapter([
      JSON.stringify({
        rubric: {
          overallScore: 38,
          assignedCefr: 'A2',
          dimensions: {
            intelligibility: 42,
            fluencyAndPacing: 34,
            naturalPhrasing: 38,
            lexicalGrammarRange: 38,
          },
          accentNeutralNote: 'Accent neutral.',
          strengths: ['Attempted response'],
          priorityFixes: ['Build short complete sentences'],
        },
        nativeRewrite: 'Simple response.',
        highlightedSpans: [],
        detectedMistakes: [],
      }),
    ]);
    const demoteEngine = new AdaptiveEngineService({
      grading: new AIGradingService(demoteLlm),
    });
    const demotedHold = await demoteEngine.runLevelUpRetest(profile.id, 'speaking', {
      transcriptOrText: 'Short sample',
    });
    expect(demotedHold.decision.outcome).toBe('held');
    expect(demotedHold.updatedSkill.consecutiveLowRetests).toBe(1);
    expect(demotedHold.updatedSkill.sessionsSinceRetest).toBe(0);

    const demoteLlm2 = new MockLLMAdapter([
      JSON.stringify({
        rubric: {
          overallScore: 38,
          assignedCefr: 'A2',
          dimensions: {
            intelligibility: 42,
            fluencyAndPacing: 34,
            naturalPhrasing: 38,
            lexicalGrammarRange: 38,
          },
          accentNeutralNote: 'Accent neutral.',
          strengths: ['Attempted response'],
          priorityFixes: ['Build short complete sentences'],
        },
        nativeRewrite: 'Simple response.',
        highlightedSpans: [],
        detectedMistakes: [],
      }),
    ]);
    const demoteEngine2 = new AdaptiveEngineService({
      grading: new AIGradingService(demoteLlm2),
    });
    const demoted = await demoteEngine2.runLevelUpRetest(profile.id, 'speaking', {
      transcriptOrText: 'Short sample',
    });
    expect(demoted.decision.outcome).toBe('demoted');
    expect(demoted.updatedSkill.cefrLevel).toBe('B1');
    expect(demoted.updatedSkill.consecutiveLowRetests).toBe(0);
    expect(demoted.updatedSkill.sessionsSinceRetest).toBe(0);
  });
});
