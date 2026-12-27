import { beforeEach, describe, expect, it } from 'vitest';
import { selectModelTier } from '../config/models';
import { mockDb } from '../lib/mockDb';
import { MockLLMAdapter } from '../services/adapters/llmAdapter';
import { AIGradingService } from '../services/aiGradingService';

describe('Sprint 2 — Placement grading engine & atomic updates', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  it('always routes placement and level_up_test to EVAL_MODEL and daily drills to FAST_MODEL', () => {
    expect(selectModelTier('placement')).toBe('EVAL_MODEL');
    expect(selectModelTier('level_up_test')).toBe('EVAL_MODEL');
    expect(selectModelTier('daily')).toBe('FAST_MODEL');
    expect(selectModelTier('weakness_drill')).toBe('FAST_MODEL');
  });

  it('grades placement, commits all 4 skill_levels atomically, and resets sessions_since_retest', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    mockDb.recordSkillSessionCompletion(profile.id, 'speaking', 70);
    expect(
      mockDb.getSkillLevels(profile.id).find((s) => s.skill === 'speaking')?.sessionsSinceRetest,
    ).toBe(1);

    const adapter = new MockLLMAdapter();
    const service = new AIGradingService(adapter);

    const output = await service.gradePlacement({
      userId: profile.id,
      listeningCorrectCount: 2,
      listeningTotalQuestions: 2,
      listeningSummaryText:
        'The speaker warns that raw signup spikes hide onboarding friction and churn.',
      speakingTranscript:
        'I built an analytics dashboard recently, and the hardest trade-off was simplicity versus speed.',
      thinkingAnswers: [
        {
          prompt: 'Missed deadline',
          text: 'Let us isolate what still blocks the client demo and share an updated timeline right now.',
          latencyMs: 1100,
        },
      ],
      writingDraft:
        'Whether we ship on Friday depends of the checkout fix. I have worked here since three years.',
    });

    expect(adapter.callHistory[0].tier).toBe('EVAL_MODEL');
    expect(output.usedFallback).toBe(false);
    expect(output.updatedSkills).toHaveLength(4);
    expect(output.updatedSkills.every((s) => s.sessionsSinceRetest === 0)).toBe(true);
    expect(mockDb.getProfile(profile.id)?.placementCompleted).toBe(true);
    expect(output.result.detectedMistakes.map((m) => m.patternCode)).toContain('prep_depend_of');
  });

  it('retries malformed LLM JSON and recovers when the retry returns valid JSON', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    const validRecovery = JSON.stringify({
      overallSummary: 'Recovered cleanly after retry.',
      skills: {
        listening: {
          cefrLevel: 'B2',
          numericScore: 71,
          confidence: 0.8,
          rationale: 'Good inference.',
        },
        speaking: {
          cefrLevel: 'B1',
          numericScore: 55,
          confidence: 0.8,
          rationale: 'Clear intent.',
        },
        thinking: {
          cefrLevel: 'B1',
          numericScore: 58,
          confidence: 0.8,
          rationale: 'Fast opening.',
        },
        writing: {
          cefrLevel: 'C1',
          numericScore: 81,
          confidence: 0.9,
          rationale: 'Strong register.',
        },
      },
      detectedMistakes: [],
    });

    const adapter = new MockLLMAdapter(['{not valid json', validRecovery]);
    const service = new AIGradingService(adapter);

    const output = await service.gradePlacement({
      userId: profile.id,
      listeningCorrectCount: 1,
      listeningTotalQuestions: 2,
      listeningSummaryText: 'Summary text.',
      speakingTranscript: 'Speaking transcript.',
      thinkingAnswers: [{ prompt: 'p1', text: 'Answer quickly', latencyMs: 1500 }],
      writingDraft: 'Clean concise draft.',
    });

    expect(output.retriesUsed).toBe(1);
    expect(output.usedFallback).toBe(false);
    expect(output.result.skills.writing.cefrLevel).toBe('C1');
  });

  it('falls back safely when LLM emits invalid payloads on every retry', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    const adapter = new MockLLMAdapter(['bad', '{"skills":{}}', 'still-bad']);
    const service = new AIGradingService(adapter);

    const output = await service.gradePlacement({
      userId: profile.id,
      listeningCorrectCount: 2,
      listeningTotalQuestions: 2,
      listeningSummaryText: 'Solid summary describing the retention trade-off.',
      speakingTranscript: 'Clear response about building a web product.',
      thinkingAnswers: [{ prompt: 'p1', text: 'Let us ship carefully.', latencyMs: 1200 }],
      writingDraft: 'This depends of our QA check.',
    });

    expect(output.usedFallback).toBe(true);
    expect(output.retriesUsed).toBe(2);
    expect(output.updatedSkills).toHaveLength(4);
    expect(output.updatedSkills.every((s) => s.sessionsSinceRetest === 0)).toBe(true);
  });

  it('increments sessionsSinceRetest monotonically across daily completions', () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    const s1 = mockDb.recordSkillSessionCompletion(profile.id, 'writing', 78);
    const s2 = mockDb.recordSkillSessionCompletion(profile.id, 'writing', 82);
    expect(s1.sessionsSinceRetest).toBe(1);
    expect(s2.sessionsSinceRetest).toBe(2);
  });
});
