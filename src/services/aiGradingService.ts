import { selectModelTier } from '../config/models';
import {
  buildFallbackCustomPrompt,
  getSpeakingCategoryById,
  type SpeakingCategoryId,
} from '../data/speakingCategories';
import { assessResponseLatency, scoreToCefr } from '../domain/cefr';
import {
  analyzeTextWeaknesses,
  capCefr,
  enforceStrictAttemptRubric,
  scrubSycophanticPraise,
} from '../domain/examinerGuardrails';
import {
  AttemptGradingResultSchema,
  PlacementResultSchema,
  SpeakingPromptOutputSchema,
  WritingGradingResultSchema,
} from '../domain/schemas';
import type {
  AttemptGradingResult,
  CefrLevel,
  PauseEvent,
  PlacementResult,
  SessionType,
  SkillLevel,
  SkillType,
  WritingGradingResult,
} from '../domain/types';
import { newUuid } from '../lib/hash';
import { defaultMockCoachRepository } from '../repositories/mockCoachRepository';
import type { CoachRepository } from '../repositories/types';
import { detectL1TransfersInText, type LLMAdapter } from './adapters/llmAdapter';
import { MockTTSAdapter, type TTSAdapter, type TTSSynthesisResult } from './adapters/ttsAdapter';

export interface PlacementSubmission {
  userId: string;
  listeningCorrectCount: number;
  listeningTotalQuestions: number;
  listeningSummaryText: string;
  speakingTranscript: string;
  speakingTelemetry?: {
    durationMs: number;
    responseLatencyMs: number;
    fillerCount: number;
    pauseCount: number;
  };
  thinkingAnswers: Array<{ prompt: string; text: string; latencyMs: number }>;
  writingDraft: string;
}

export interface AttemptGradingInput {
  skill: 'speaking' | 'thinking' | 'listening';
  sessionType: SessionType;
  prompt: string;
  transcript: string;
  fillerCount: number;
  pauseEvents: PauseEvent[];
  responseLatencyMs: number | null;
  targetCefr: CefrLevel;
  accentLabel?: string; // Intentionally ignored for scoring — accent-neutral guarantee.
}

export interface SpeakingPromptGenerationInput {
  categoryId: SpeakingCategoryId;
  cefrLevel: CefrLevel;
  focusTopic?: string;
  recentPrompts?: string[];
}

export interface SpeakingPromptGenerationResult {
  prompt: string;
  angleLabel: string;
  talkingPoints: string[];
  modelUsed: string;
  source: 'ai' | 'fallback';
}

const STRICT_EXAMINER_BASE =
  'You are a strict, neutral IELTS / Cambridge CEFR examiner — NOT a cheerleader. NEVER use flattering filler ("excellent", "great job", "impressive", "well done", "good effort") unless the response genuinely meets C1/C2 criteria. Zero grammar errors does NOT equal a high score: basic/repetitive words ("very good", "thing", "make", "important"), choppy S-V-O clauses, or French/Arabic/Darja literal translations cap CEFR at A2 or B1. Never penalize speaker accent.';

function buildFallbackPlacement(submission: PlacementSubmission): PlacementResult {
  const ratio =
    submission.listeningTotalQuestions > 0
      ? submission.listeningCorrectCount / submission.listeningTotalQuestions
      : 0.5;
  const listeningScore = Math.max(
    25,
    Math.min(88, Math.round(ratio * 66 + Math.min(20, submission.listeningSummaryText.length / 8))),
  );
  const spkAnalysis = analyzeTextWeaknesses(submission.speakingTranscript);
  let speakingScore = Math.max(25, Math.min(82, Math.round(32 + spkAnalysis.wordCount * 0.9)));
  if (spkAnalysis.wordCount < 15) {
    speakingScore = Math.min(speakingScore, 44);
  } else if (spkAnalysis.isBasicRepetitive) {
    speakingScore = Math.min(speakingScore, 58);
  }
  if (
    (submission.speakingTelemetry?.fillerCount ?? 0) >= 4 ||
    (submission.speakingTelemetry?.pauseCount ?? 0) >= 3
  ) {
    speakingScore = Math.min(speakingScore, 54);
  }

  const avgLatency =
    submission.thinkingAnswers.length > 0
      ? submission.thinkingAnswers.reduce((s, a) => s + a.latencyMs, 0) /
        submission.thinkingAnswers.length
      : 2800;
  const thkAnalysis = analyzeTextWeaknesses(
    submission.thinkingAnswers.map((a) => a.text).join(' '),
  );
  let thinkingScore = Math.max(25, Math.min(84, Math.round(74 - avgLatency / 120)));
  if (thkAnalysis.isBasicRepetitive) thinkingScore = Math.min(thinkingScore, 58);

  const transfer = detectL1TransfersInText(submission.writingDraft);
  const wrtAnalysis = analyzeTextWeaknesses(submission.writingDraft);
  let writingScore = Math.max(
    25,
    Math.min(88, Math.round(40 + wrtAnalysis.wordCount * 0.75 - transfer.mistakes.length * 6)),
  );
  if (wrtAnalysis.isBasicRepetitive) writingScore = Math.min(writingScore, 58);

  return {
    overallSummary:
      'Diagnostic completed via strict deterministic rubric fallback after malformed model output.',
    skills: {
      listening: {
        cefrLevel: scoreToCefr(listeningScore),
        numericScore: listeningScore,
        confidence: 0.68,
        rationale: 'Fallback score computed from comprehension accuracy and summary depth.',
      },
      speaking: {
        cefrLevel: scoreToCefr(speakingScore),
        numericScore: speakingScore,
        confidence: 0.62,
        rationale:
          spkAnalysis.wordCount < 15
            ? 'Response under 15 words; capped at A2 under strict examiner rubric.'
            : 'Strict accent-neutral fallback scored on lexical variety, volume, and hesitation.',
      },
      thinking: {
        cefrLevel: scoreToCefr(thinkingScore),
        numericScore: thinkingScore,
        confidence: 0.65,
        rationale: `Fallback score based on ${(avgLatency / 1000).toFixed(1)}s response latency.`,
      },
      writing: {
        cefrLevel: scoreToCefr(writingScore),
        numericScore: writingScore,
        confidence: 0.7,
        rationale: 'Fallback score based on range, clarity, and detected L1 transfer count.',
      },
    },
    detectedMistakes: transfer.mistakes,
  };
}

export class AIGradingService {
  private readonly llm: LLMAdapter;
  private readonly tts: TTSAdapter;
  private readonly repository: CoachRepository;

  constructor(
    llm: LLMAdapter,
    tts: TTSAdapter = new MockTTSAdapter(),
    repository: CoachRepository = defaultMockCoachRepository,
  ) {
    this.llm = llm;
    this.tts = tts;
    this.repository = repository;
  }

  public async synthesizeRewrite(
    nativeRewriteText: string,
    voiceId?: string,
  ): Promise<TTSSynthesisResult> {
    return this.tts.synthesize(nativeRewriteText, voiceId);
  }

  public async generateSpeakingPrompt(
    input: SpeakingPromptGenerationInput,
  ): Promise<SpeakingPromptGenerationResult> {
    const category = getSpeakingCategoryById(input.categoryId);
    const focusTopic = (input.focusTopic ?? '').trim();
    const recentPrompts = (input.recentPrompts ?? []).slice(-6);

    const systemPrompt = [
      'You are a sharp, energetic English speaking host designing prompts for learners aged 18 to 30.',
      `Match vocabulary and complexity strictly to CEFR ${input.cefrLevel}.`,
      'Never write boring textbook questions like "What do you want to do?", "Describe your hobby", or "Why is X important?".',
      'Frame each prompt like a real conversation: a match breakdown, hot take, pitch, debate, story, or realistic scenario.',
      focusTopic.length > 0
        ? `Center the question directly on the learner's chosen focus: "${focusTopic}".`
        : `Keep the prompt fresh and tightly inside ${category.label}.`,
      'Avoid repeating any prompt in recentPrompts. Return ONLY strict JSON with prompt, angleLabel, and 3 short talkingPoints.',
    ].join(' ');

    const userPrompt = JSON.stringify({
      categoryId: category.id,
      categoryLabel: category.label,
      tagline: category.tagline,
      cefrLevel: input.cefrLevel,
      focusTopic,
      recentPrompts,
    });

    for (let attempt = 0; attempt <= 1; attempt += 1) {
      try {
        const res = await this.llm.completeJson({
          tier: 'FAST_MODEL',
          task: 'speaking_prompt',
          sessionType: 'daily',
          systemPrompt:
            attempt === 0
              ? systemPrompt
              : `${systemPrompt} Previous output failed schema validation. Emit strict valid JSON only.`,
          userPrompt,
          repairAttempt: attempt,
        });
        const parsed = SpeakingPromptOutputSchema.safeParse(JSON.parse(res.rawJson));
        if (parsed.success) {
          return {
            prompt: parsed.data.prompt,
            angleLabel: parsed.data.angleLabel,
            talkingPoints: parsed.data.talkingPoints,
            modelUsed: res.modelUsed,
            source: 'ai',
          };
        }
      } catch {
        // Retry once on malformed JSON or transient upstream errors.
      }
    }

    const fallback = buildFallbackCustomPrompt(category, input.cefrLevel, focusTopic);
    return {
      prompt: fallback.prompt,
      angleLabel: fallback.angleLabel,
      talkingPoints: [...fallback.talkingPoints],
      modelUsed: 'fallback-local',
      source: 'fallback',
    };
  }

  public async gradePlacement(
    submission: PlacementSubmission,
    maxRetries = 2,
  ): Promise<{
    result: PlacementResult;
    updatedSkills: SkillLevel[];
    modelUsed: string;
    usedFallback: boolean;
    retriesUsed: number;
  }> {
    const tier = selectModelTier('placement'); // ALWAYS EVAL_MODEL
    const ratio =
      submission.listeningTotalQuestions > 0
        ? submission.listeningCorrectCount / submission.listeningTotalQuestions
        : 0.5;
    const listeningScore = Math.round(
      ratio * 72 +
        Math.min(
          20,
          submission.listeningSummaryText.trim().split(/\s+/).filter(Boolean).length * 0.8,
        ),
    );

    const userPrompt = JSON.stringify({
      listeningScore,
      speakingTranscript: submission.speakingTranscript,
      speakingTelemetry: submission.speakingTelemetry,
      thinkingAnswers: submission.thinkingAnswers,
      writingDraft: submission.writingDraft,
    });

    const systemPrompt = `${STRICT_EXAMINER_BASE} Grade listening, speaking, thinking, and writing independently (A1-C2) across Lexical Resource, Fluency/Pacing, Naturalness/Style, and Grammatical Range. Speaking under 15 words cannot exceed A2. Return STRICT JSON only.`;

    let parsed: PlacementResult | null = null;
    let modelUsed = 'fallback-deterministic';
    let retriesUsed = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const res = await this.llm.completeJson({
          tier,
          task: 'placement',
          systemPrompt:
            attempt === 0
              ? systemPrompt
              : `${systemPrompt} Previous output failed JSON schema validation. Repair and emit strict valid JSON only.`,
          userPrompt,
          repairAttempt: attempt,
        });
        modelUsed = res.modelUsed;
        const jsonCandidate: unknown = JSON.parse(res.rawJson);
        const validation = PlacementResultSchema.safeParse(jsonCandidate);
        if (validation.success) {
          parsed = validation.data;
          break;
        }
      } catch {
        // Malformed JSON or invalid structure triggers retry.
      }
      if (attempt < maxRetries) {
        retriesUsed += 1;
      }
    }

    const usedFallback = parsed === null;
    const baseResult = parsed ?? buildFallbackPlacement(submission);

    // Apply strict anti-sycophancy & cap guardrails on speaking/thinking/writing
    const spkAnalysis = analyzeTextWeaknesses(submission.speakingTranscript);
    const spkScore =
      spkAnalysis.wordCount < 15
        ? Math.min(baseResult.skills.speaking.numericScore, 47)
        : spkAnalysis.isBasicRepetitive
          ? Math.min(baseResult.skills.speaking.numericScore, 60)
          : baseResult.skills.speaking.numericScore;
    const spkCefr = capCefr(
      spkAnalysis.wordCount < 15
        ? capCefr(baseResult.skills.speaking.cefrLevel, 'A2')
        : spkAnalysis.isBasicRepetitive
          ? capCefr(baseResult.skills.speaking.cefrLevel, 'B1')
          : baseResult.skills.speaking.cefrLevel,
      scoreToCefr(spkScore),
    );
    const finalResult: PlacementResult = {
      ...baseResult,
      overallSummary: scrubSycophanticPraise(baseResult.overallSummary, spkCefr),
      skills: {
        ...baseResult.skills,
        speaking: {
          ...baseResult.skills.speaking,
          numericScore: spkScore,
          cefrLevel: spkCefr,
          rationale: scrubSycophanticPraise(baseResult.skills.speaking.rationale, spkCefr),
        },
      },
    };

    const sessionId = newUuid();
    const createdSession = await this.repository.addSession({
      id: sessionId,
      userId: submission.userId,
      sessionType: 'placement',
      status: 'in_progress',
      targetSkills: ['listening', 'speaking', 'thinking', 'writing'],
      planJson: { usedFallback, modelUsed },
      startedAt: new Date().toISOString(),
      completedAt: null,
    });

    const skillPayload: Record<
      SkillType,
      { cefrLevel: CefrLevel; numericScore: number; confidence: number }
    > = {
      listening: {
        cefrLevel: finalResult.skills.listening.cefrLevel,
        numericScore: finalResult.skills.listening.numericScore,
        confidence: finalResult.skills.listening.confidence,
      },
      speaking: {
        cefrLevel: finalResult.skills.speaking.cefrLevel,
        numericScore: finalResult.skills.speaking.numericScore,
        confidence: finalResult.skills.speaking.confidence,
      },
      thinking: {
        cefrLevel: finalResult.skills.thinking.cefrLevel,
        numericScore: finalResult.skills.thinking.numericScore,
        confidence: finalResult.skills.thinking.confidence,
      },
      writing: {
        cefrLevel: finalResult.skills.writing.cefrLevel,
        numericScore: finalResult.skills.writing.numericScore,
        confidence: finalResult.skills.writing.confidence,
      },
    };

    const updatedSkills = await this.repository.commitPlacementAtomic(
      submission.userId,
      createdSession.id,
      skillPayload,
    );

    return {
      result: finalResult,
      updatedSkills,
      modelUsed,
      usedFallback,
      retriesUsed,
    };
  }

  public async gradeAttempt(
    input: AttemptGradingInput,
    maxRetries = 2,
  ): Promise<{ result: AttemptGradingResult; modelUsed: string; usedFallback: boolean }> {
    const tier = selectModelTier(input.sessionType);
    // Explicitly omit accentLabel from LLM payload to guarantee accent-neutral grading.
    const sanitizedPrompt = JSON.stringify({
      skill: input.skill,
      prompt: input.prompt,
      transcript: input.transcript,
      fillerCount: input.fillerCount,
      pauseCount: input.pauseEvents.length,
      responseLatencyMs: input.responseLatencyMs,
      targetCefr: input.targetCefr,
    });

    const systemPrompt = `${STRICT_EXAMINER_BASE} Grade strictly across Lexical Resource, Fluency/Pacing (factor fillerCount, pauseCount, responseLatencyMs), Naturalness/Style, and Grammatical Range. For A1-B2 responses, issues and naturalRewrite/nativeRewrite must NEVER be empty even with 0 grammar errors. Return strict JSON.`;

    let parsed: AttemptGradingResult | null = null;
    let modelUsed = 'fallback-deterministic';

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const res = await this.llm.completeJson({
          tier,
          task: 'attempt',
          sessionType: input.sessionType,
          systemPrompt,
          userPrompt: sanitizedPrompt,
          repairAttempt: attempt,
        });
        modelUsed = res.modelUsed;
        const rawObj = JSON.parse(res.rawJson) as Record<string, unknown>;
        if (rawObj && typeof rawObj === 'object' && !Array.isArray(rawObj)) {
          const nativeVal = typeof rawObj.nativeRewrite === 'string' ? rawObj.nativeRewrite : '';
          const naturalVal = typeof rawObj.naturalRewrite === 'string' ? rawObj.naturalRewrite : '';
          if (!nativeVal && naturalVal) rawObj.nativeRewrite = naturalVal;
          if (nativeVal && !naturalVal) rawObj.naturalRewrite = nativeVal;
        }
        const validation = AttemptGradingResultSchema.safeParse(rawObj);
        if (validation.success) {
          parsed = validation.data;
          break;
        }
      } catch {
        // Retry on malformed JSON.
      }
    }

    const analysis = analyzeTextWeaknesses(input.transcript);
    const skipShortLengthCap =
      input.sessionType === 'level_up_test' &&
      analysis.wordCount < 5 &&
      !analysis.isBasicRepetitive;

    if (parsed) {
      const guarded = enforceStrictAttemptRubric({
        skill: input.skill,
        transcript: input.transcript,
        fillerCount: input.fillerCount,
        pauseCount: input.pauseEvents.length,
        responseLatencyMs: input.responseLatencyMs,
        rubric: parsed.rubric,
        nativeRewrite: parsed.nativeRewrite,
        naturalRewrite: parsed.naturalRewrite,
        issues: parsed.issues,
        skipShortLengthCap,
      });
      return {
        modelUsed,
        usedFallback: false,
        result: {
          ...parsed,
          rubric: guarded.rubric,
          nativeRewrite: guarded.nativeRewrite,
          naturalRewrite: guarded.naturalRewrite,
          issues: guarded.issues,
          highlightedSpans:
            parsed.highlightedSpans.length > 0
              ? parsed.highlightedSpans
              : guarded.issues.map((i) => ({
                  phrase: i.quote,
                  reason: i.explanation,
                  l1Transfer: i.l1Transfer ?? 'none',
                })),
        },
      };
    }

    const fallbackScore = Math.max(
      28,
      Math.min(76, 36 + analysis.wordCount * 1.1 - input.fillerCount * 2),
    );
    const guardedFallback = enforceStrictAttemptRubric({
      skill: input.skill,
      transcript: input.transcript,
      fillerCount: input.fillerCount,
      pauseCount: input.pauseEvents.length,
      responseLatencyMs: input.responseLatencyMs,
      rubric: {
        overallScore: Math.round(fallbackScore),
        assignedCefr: scoreToCefr(fallbackScore),
        dimensions: {
          intelligibility: Math.min(88, Math.round(fallbackScore + 10)),
          fluencyAndPacing: Math.max(25, Math.round(fallbackScore - input.fillerCount * 3)),
          naturalPhrasing: Math.round(fallbackScore - 4),
          lexicalGrammarRange: Math.round(fallbackScore - 6),
        },
        accentNeutralNote: 'Accent is never penalized. Strict deterministic fallback rubric used.',
        strengths: ['Completed spoken output addressing the prompt'],
        priorityFixes: ['Replace generic phrasing with sharper collocations and natural rhythm'],
      },
      nativeRewrite: analysis.upgradedRewrite,
      naturalRewrite: analysis.upgradedRewrite,
      issues: analysis.issues,
      skipShortLengthCap,
    });

    return {
      modelUsed,
      usedFallback: true,
      result: {
        rubric: guardedFallback.rubric,
        nativeRewrite: guardedFallback.nativeRewrite,
        naturalRewrite: guardedFallback.naturalRewrite,
        issues: guardedFallback.issues,
        highlightedSpans: guardedFallback.issues.map((i) => ({
          phrase: i.quote,
          reason: i.explanation,
          l1Transfer: i.l1Transfer ?? 'none',
        })),
        latencyAssessment:
          input.responseLatencyMs !== null
            ? assessResponseLatency(input.responseLatencyMs)
            : undefined,
        detectedMistakes: analysis.styleMistakes.map((m) => ({ ...m, skill: input.skill })),
      },
    };
  }

  public async gradeWriting(
    draft: string,
    prompt: string,
    targetCefr: CefrLevel,
    sessionType: SessionType = 'daily',
    maxRetries = 2,
  ): Promise<{ result: WritingGradingResult; modelUsed: string; usedFallback: boolean }> {
    const tier = selectModelTier(sessionType);
    const userPrompt = JSON.stringify({ draft, prompt, targetCefr });
    const systemPrompt = `${STRICT_EXAMINER_BASE} Grade written clarity, natural collocations, register, and grammatical range. For A1-B2 drafts, return non-empty issues and explanations even with 0 grammar errors. Return strict JSON with rubric, 3 tone rewrites (conversational, concise, professional), explanations, issues, and detectedMistakes.`;

    let parsed: WritingGradingResult | null = null;
    let modelUsed = 'fallback-deterministic';

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const res = await this.llm.completeJson({
          tier,
          task: 'writing',
          sessionType,
          systemPrompt,
          userPrompt,
          repairAttempt: attempt,
        });
        modelUsed = res.modelUsed;
        const validation = WritingGradingResultSchema.safeParse(JSON.parse(res.rawJson));
        if (validation.success) {
          parsed = validation.data;
          break;
        }
      } catch {
        // Retry on malformed JSON.
      }
    }

    if (parsed) {
      const analysis = analyzeTextWeaknesses(draft);
      const cefr = analysis.isBasicRepetitive
        ? capCefr(parsed.rubric.assignedCefr, 'B1')
        : parsed.rubric.assignedCefr;
      const overall = analysis.isBasicRepetitive
        ? Math.min(parsed.rubric.overallScore, 60)
        : parsed.rubric.overallScore;
      const finalCefr = capCefr(cefr, scoreToCefr(overall));
      const issues =
        parsed.issues && parsed.issues.length > 0
          ? parsed.issues
          : finalCefr !== 'C1' && finalCefr !== 'C2'
            ? analysis.issues
            : [];
      const trimTo20Words = (text: string) => {
        const words = text.trim().split(/\s+/);
        return words.length <= 20 ? text.trim() : `${words.slice(0, 20).join(' ')}…`;
      };
      const focusedRepairs = (parsed.explanations ?? []).slice(0, 3).map((exp) => ({
        ...exp,
        why: trimTo20Words(exp.why),
        feedbackMode: exp.l1Transfer !== 'none' ? ('direct' as const) : ('indirect' as const),
      }));
      return {
        modelUsed,
        usedFallback: false,
        result: {
          ...parsed,
          tones: {
            conversational: {
              ...parsed.tones.conversational,
              suggestedChunk:
                parsed.tones.conversational.suggestedChunk ?? 'work through the blocker',
            },
            concise: {
              ...parsed.tones.concise,
              suggestedChunk: parsed.tones.concise.suggestedChunk ?? 'cut the friction',
            },
            professional: {
              ...parsed.tones.professional,
              suggestedChunk:
                parsed.tones.professional.suggestedChunk ?? 'align on the release window',
            },
          },
          focusedRepairs,
          rubric: {
            ...parsed.rubric,
            overallScore: overall,
            assignedCefr: finalCefr,
            accentNeutralNote: scrubSycophanticPraise(parsed.rubric.accentNeutralNote, finalCefr),
            strengths: parsed.rubric.strengths.map((s) => scrubSycophanticPraise(s, finalCefr)),
            priorityFixes: parsed.rubric.priorityFixes.map((s) =>
              scrubSycophanticPraise(s, finalCefr),
            ),
          },
          issues,
        },
      };
    }

    const transfer = detectL1TransfersInText(draft);
    const analysis = analyzeTextWeaknesses(draft);
    const clean = transfer.rewritten.trim() || draft.trim();
    const score = Math.max(
      28,
      Math.min(analysis.isBasicRepetitive ? 58 : 82, 54 - transfer.mistakes.length * 5),
    );
    return {
      modelUsed,
      usedFallback: true,
      result: {
        rubric: {
          overallScore: score,
          assignedCefr: scoreToCefr(score),
          dimensions: {
            intelligibility: Math.min(90, score + 10),
            fluencyAndPacing: score,
            naturalPhrasing: Math.max(28, score - transfer.mistakes.length * 4),
            lexicalGrammarRange: Math.max(28, score - (analysis.isBasicRepetitive ? 6 : 0)),
          },
          accentNeutralNote: 'Scored on written clarity, lexical precision, and natural phrasing.',
          strengths: ['Submitted draft addressed the prompt'],
          priorityFixes:
            transfer.mistakes.length > 0
              ? [transfer.mistakes[0].label]
              : ['Replace generic phrasing with sharper tone-matched collocations'],
        },
        tones: {
          conversational: {
            rewrite: clean,
            summary: 'Natural everyday phrasing.',
            suggestedChunk: 'work through the blocker',
          },
          concise: {
            rewrite: clean,
            summary: 'Trimmed for fast reading.',
            suggestedChunk: 'cut the friction',
          },
          professional: {
            rewrite: clean,
            summary: 'Polished workplace register.',
            suggestedChunk: 'align on the release window',
          },
        },
        explanations: transfer.explanations,
        focusedRepairs: transfer.explanations.slice(0, 3).map((exp) => ({
          ...exp,
          feedbackMode: exp.l1Transfer !== 'none' ? ('direct' as const) : ('indirect' as const),
        })),
        issues: analysis.issues,
        detectedMistakes: transfer.mistakes,
      },
    };
  }
}
