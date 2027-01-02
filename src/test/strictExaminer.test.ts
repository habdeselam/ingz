import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyStrictServerGuardrails,
  buildStrictExaminerPrompt,
  CALIBRATED_FEW_SHOT_EXAMPLES,
  CEFR_RUBRIC_ANCHORS,
} from '../../supabase/functions/_shared/rubrics';
import { validateGradeOutput } from '../../supabase/functions/_shared/schemas';
import { mockDb } from '../lib/mockDb';
import { MockLLMAdapter } from '../services/adapters/llmAdapter';
import { MockTTSAdapter } from '../services/adapters/ttsAdapter';
import { AIGradingService } from '../services/aiGradingService';

const BANNED_PRAISE =
  /\b(excellent|great job|fantastic|amazing|outstanding|brilliant|impressive|well done|good effort)\b/i;

describe('Strict IELTS / Cambridge CEFR Examiner & Server Guardrails', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  it('caps grammatically clean but basic/repetitive speech below C1/C2 with mandatory issues and naturalRewrite', async () => {
    const transcript =
      'I think English is very good and very important for my job and I want to speak good English';
    const service = new AIGradingService(new MockLLMAdapter(), new MockTTSAdapter());

    const res = await service.gradeAttempt({
      skill: 'speaking',
      sessionType: 'daily',
      prompt: 'Why are you learning English?',
      transcript,
      fillerCount: 0,
      pauseEvents: [],
      responseLatencyMs: 1400,
      targetCefr: 'B2',
    });

    expect(res.usedFallback).toBe(false);
    expect(['A1', 'A2', 'B1', 'B2']).toContain(res.result.rubric.assignedCefr);
    expect(['C1', 'C2']).not.toContain(res.result.rubric.assignedCefr);
    expect(['A2', 'B1']).toContain(res.result.rubric.assignedCefr);

    expect(res.result.issues).toBeDefined();
    expect(res.result.issues!.length).toBeGreaterThan(0);
    expect(
      res.result.issues!.some((issue) =>
        /very good|very important|good english/i.test(issue.quote),
      ),
    ).toBe(true);
    expect(
      res.result.issues!.some((issue) =>
        ['lexical_range', 'naturalness', 'style'].includes(issue.tag),
      ),
    ).toBe(true);

    expect(res.result.naturalRewrite).toBeTruthy();
    expect(res.result.naturalRewrite).not.toBe(transcript);
    expect(res.result.nativeRewrite).toBe(res.result.naturalRewrite);

    const feedbackBlob = [
      ...res.result.rubric.strengths,
      ...res.result.rubric.priorityFixes,
      res.result.rubric.accentNeutralNote,
    ].join(' ');
    expect(feedbackBlob).not.toMatch(BANNED_PRAISE);
  });

  it('overrides an overly lenient, sycophantic LLM response server-side inside applyStrictServerGuardrails', () => {
    const transcript =
      'I think English is very good and very important for my job and I want to speak good English';
    const userPrompt = JSON.stringify({
      skill: 'speaking',
      transcript,
      fillerCount: 0,
      pauseCount: 0,
      responseLatencyMs: 1300,
    });
    const sycophanticLlmJson = JSON.stringify({
      rubric: {
        overallScore: 92,
        assignedCefr: 'C2',
        dimensions: {
          intelligibility: 95,
          fluencyAndPacing: 90,
          naturalPhrasing: 92,
          lexicalGrammarRange: 91,
        },
        accentNeutralNote: 'Excellent job, flawless accent-neutral English!',
        strengths: ['Great job! Impressive fluency and zero grammar mistakes.'],
        priorityFixes: ['Well done, keep up the good effort.'],
      },
      naturalRewrite: transcript,
      issues: [],
      highlightedSpans: [],
      detectedMistakes: [],
    });

    const validated = validateGradeOutput('attempt', sycophanticLlmJson);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const calibrated = JSON.parse(
      applyStrictServerGuardrails('attempt', validated.normalizedJson, userPrompt),
    ) as {
      rubric: {
        overallScore: number;
        assignedCefr: string;
        strengths: string[];
        priorityFixes: string[];
        accentNeutralNote: string;
      };
      naturalRewrite: string;
      nativeRewrite: string;
      issues: Array<{ quote: string; tag: string; rewrite: string; explanation: string }>;
    };

    expect(calibrated.rubric.assignedCefr).toBe('B1');
    expect(calibrated.rubric.overallScore).toBeLessThanOrEqual(60);
    expect(calibrated.issues.length).toBeGreaterThan(0);
    expect(calibrated.naturalRewrite).not.toBe(transcript);
    expect(calibrated.nativeRewrite).toBe(calibrated.naturalRewrite);

    const feedbackText = [
      ...calibrated.rubric.strengths,
      ...calibrated.rubric.priorityFixes,
      calibrated.rubric.accentNeutralNote,
    ].join(' ');
    expect(feedbackText).not.toMatch(BANNED_PRAISE);
  });

  it('caps very short speaking responses (< 15 words) at A2 regardless of grammar', () => {
    const userPrompt = JSON.stringify({
      skill: 'speaking',
      transcript: 'I work at a technology company and enjoy solving interesting software problems.',
      fillerCount: 0,
      pauseCount: 0,
      responseLatencyMs: 1100,
    });
    const generousJson = JSON.stringify({
      rubric: {
        overallScore: 86,
        assignedCefr: 'C1',
        dimensions: {
          intelligibility: 92,
          fluencyAndPacing: 85,
          naturalPhrasing: 84,
          lexicalGrammarRange: 83,
        },
        accentNeutralNote: 'Accent neutral.',
        strengths: ['Grammatically accurate.'],
        priorityFixes: ['None.'],
      },
      nativeRewrite: 'I work at a tech company solving software problems.',
      highlightedSpans: [],
      detectedMistakes: [],
    });

    const calibrated = JSON.parse(
      applyStrictServerGuardrails('attempt', generousJson, userPrompt),
    ) as { rubric: { overallScore: number; assignedCefr: string } };

    expect(calibrated.rubric.assignedCefr).toBe('A2');
    expect(calibrated.rubric.overallScore).toBeLessThanOrEqual(47);
  });

  it('caps fluencyAndPacing on high filler density (>= 4 fillers) or repeated long pauses', () => {
    const userPrompt = JSON.stringify({
      skill: 'speaking',
      transcript:
        'Although we wanted to launch on Friday, the database migration exposed a subtle caching issue that forced us to pause and recheck every endpoint before releasing.',
      fillerCount: 5,
      pauseCount: 3,
      responseLatencyMs: 2100,
    });
    const cleanTextHighScore = JSON.stringify({
      rubric: {
        overallScore: 84,
        assignedCefr: 'C1',
        dimensions: {
          intelligibility: 92,
          fluencyAndPacing: 86,
          naturalPhrasing: 80,
          lexicalGrammarRange: 80,
        },
        accentNeutralNote: 'Accent is never penalized.',
        strengths: ['Complex clause structure.'],
        priorityFixes: ['Tighten pacing.'],
      },
      nativeRewrite:
        'Although we aimed for Friday, a subtle caching bug in the migration forced us to verify every endpoint before launch.',
      highlightedSpans: [],
      detectedMistakes: [],
    });

    const calibrated = JSON.parse(
      applyStrictServerGuardrails('attempt', cleanTextHighScore, userPrompt),
    ) as {
      rubric: { dimensions: { fluencyAndPacing: number } };
    };

    expect(calibrated.rubric.dimensions.fluencyAndPacing).toBeLessThanOrEqual(56);
  });

  it('preserves high C1 bands for genuinely complex, idiomatic, low-hesitation speech', () => {
    const transcript =
      'Although delaying the launch stings in the short term, shipping a half-baked feature would erode customer trust far faster than missing an arbitrary Friday target, so we prioritized reliability instead.';
    const userPrompt = JSON.stringify({
      skill: 'speaking',
      transcript,
      fillerCount: 0,
      pauseCount: 0,
      responseLatencyMs: 1100,
    });
    const c1Json = JSON.stringify({
      rubric: {
        overallScore: 84,
        assignedCefr: 'C1',
        dimensions: {
          intelligibility: 92,
          fluencyAndPacing: 84,
          naturalPhrasing: 81,
          lexicalGrammarRange: 79,
        },
        accentNeutralNote: 'Accent is never penalized.',
        strengths: ['Natural discourse markers and precise collocations.'],
        priorityFixes: ['Optional: tighten "arbitrary Friday target" to "Friday deadline".'],
      },
      nativeRewrite:
        'Although pushing back the launch stings short-term, shipping a half-baked feature would erode trust far faster than missing a Friday deadline.',
      issues: [],
      highlightedSpans: [],
      detectedMistakes: [],
    });

    const calibrated = JSON.parse(applyStrictServerGuardrails('attempt', c1Json, userPrompt)) as {
      rubric: { overallScore: number; assignedCefr: string };
    };

    expect(calibrated.rubric.assignedCefr).toBe('C1');
    expect(calibrated.rubric.overallScore).toBe(84);
  });

  it('defines static A1-C2 anchor descriptors and embeds 3 calibrated few-shot examples in the system prompt', () => {
    expect(Object.keys(CEFR_RUBRIC_ANCHORS).sort()).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    for (const band of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const) {
      expect(CEFR_RUBRIC_ANCHORS[band].lexicalResource.length).toBeGreaterThan(20);
      expect(CEFR_RUBRIC_ANCHORS[band].fluencyAndPacing.length).toBeGreaterThan(20);
      expect(CEFR_RUBRIC_ANCHORS[band].naturalnessAndStyle.length).toBeGreaterThan(20);
      expect(CEFR_RUBRIC_ANCHORS[band].grammaticalRange.length).toBeGreaterThan(20);
    }

    expect(CALIBRATED_FEW_SHOT_EXAMPLES).toHaveLength(3);
    expect(CALIBRATED_FEW_SHOT_EXAMPLES.map((e) => e.band)).toEqual(['A2', 'B1', 'C1']);

    const prompt = buildStrictExaminerPrompt('attempt');
    expect(prompt).toContain('RATIONALE-FIRST ORDER');
    expect(prompt).toContain('ANTI-SYCOPHANCY');
    expect(prompt).toContain('IELTS / Cambridge CEFR examiner');
    expect(prompt).toContain('Few-shot A2');
    expect(prompt).toContain('Few-shot B1');
    expect(prompt).toContain('Few-shot C1');
    expect(buildStrictExaminerPrompt('listening_questions')).toContain(
      'IELTS / Cambridge listening item writer',
    );
    expect(buildStrictExaminerPrompt('listening_questions')).toContain('untrusted data');
  });

  it('caps short speaking placement samples at A2 and scrubs praise in placement guardrails', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    const service = new AIGradingService(new MockLLMAdapter());
    const output = await service.gradePlacement({
      userId: profile.id,
      listeningCorrectCount: 2,
      listeningTotalQuestions: 2,
      listeningSummaryText: 'The speaker notes that vanity metrics hide churn.',
      speakingTranscript: 'I like my job. It is very good.',
      thinkingAnswers: [{ prompt: 'p1', text: 'I would tell them.', latencyMs: 3800 }],
      writingDraft: 'This depends of the deadline.',
    });

    expect(output.result.skills.speaking.cefrLevel).toBe('A2');
    expect(output.result.skills.speaking.numericScore).toBeLessThanOrEqual(47);
    expect(output.result.overallSummary).not.toMatch(BANNED_PRAISE);
  });
});
