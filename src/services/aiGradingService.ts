import { selectModelTier } from '../config/models';
import { assessResponseLatency, scoreToCefr } from '../domain/cefr';
import {
  AttemptGradingResultSchema,
  PlacementResultSchema,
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

function buildFallbackPlacement(submission: PlacementSubmission): PlacementResult {
  const ratio =
    submission.listeningTotalQuestions > 0
      ? submission.listeningCorrectCount / submission.listeningTotalQuestions
      : 0.5;
  const listeningScore = Math.max(
    25,
    Math.min(92, Math.round(ratio * 70 + Math.min(22, submission.listeningSummaryText.length / 8))),
  );
  const speakingScore = Math.max(
    25,
    Math.min(
      90,
      Math.round(40 + submission.speakingTranscript.split(/\s+/).filter(Boolean).length * 0.9),
    ),
  );
  const avgLatency =
    submission.thinkingAnswers.length > 0
      ? submission.thinkingAnswers.reduce((s, a) => s + a.latencyMs, 0) /
        submission.thinkingAnswers.length
      : 2800;
  const thinkingScore = Math.max(25, Math.min(88, Math.round(78 - avgLatency / 120)));
  const transfer = detectL1TransfersInText(submission.writingDraft);
  const writingScore = Math.max(
    25,
    Math.min(
      92,
      Math.round(
        45 +
          submission.writingDraft.split(/\s+/).filter(Boolean).length * 0.8 -
          transfer.mistakes.length * 5,
      ),
    ),
  );

  return {
    overallSummary:
      'Diagnostic completed via deterministic rubric fallback after malformed model output.',
    skills: {
      listening: {
        cefrLevel: scoreToCefr(listeningScore),
        numericScore: listeningScore,
        confidence: 0.68,
        rationale: 'Fallback score computed from comprehension accuracy and summary length.',
      },
      speaking: {
        cefrLevel: scoreToCefr(speakingScore),
        numericScore: speakingScore,
        confidence: 0.62,
        rationale: 'Fallback accent-neutral score computed from spoken output volume.',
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
        rationale: 'Fallback score based on clarity and detected L1 transfer count.',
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

    const systemPrompt =
      'You are an analytic CEFR grader (A1-C2). Grade listening, speaking, thinking, and writing independently. Never penalize accents. Return STRICT JSON only.';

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
    const finalResult = parsed ?? buildFallbackPlacement(submission);

    // Record placement session & commit all 4 skill_levels atomically via repository (fail-closed in live mode).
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

    const systemPrompt =
      'You are an accent-neutral English output coach. NEVER penalize speaker accent. Score intelligibility, fluencyAndPacing, naturalPhrasing, lexicalGrammarRange (0-100). Return strict JSON.';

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
        const validation = AttemptGradingResultSchema.safeParse(JSON.parse(res.rawJson));
        if (validation.success) {
          parsed = validation.data;
          break;
        }
      } catch {
        // Retry on malformed JSON.
      }
    }

    if (parsed) {
      return { result: parsed, modelUsed, usedFallback: false };
    }

    const fallbackScore = Math.max(
      30,
      Math.min(90, 50 + input.transcript.split(/\s+/).filter(Boolean).length),
    );
    return {
      modelUsed,
      usedFallback: true,
      result: {
        rubric: {
          overallScore: fallbackScore,
          assignedCefr: scoreToCefr(fallbackScore),
          dimensions: {
            intelligibility: Math.min(95, fallbackScore + 8),
            fluencyAndPacing: Math.max(30, fallbackScore - input.fillerCount * 2),
            naturalPhrasing: fallbackScore,
            lexicalGrammarRange: fallbackScore,
          },
          accentNeutralNote: 'Accent is never penalized. Fallback deterministic rubric used.',
          strengths: ['Completed spoken output under prompt constraints'],
          priorityFixes: ['Review pause timing and repeat the natural rewrite aloud'],
        },
        nativeRewrite: input.transcript.trim() || "I'd keep the explanation simple and direct.",
        highlightedSpans: [],
        latencyAssessment:
          input.responseLatencyMs !== null
            ? assessResponseLatency(input.responseLatencyMs)
            : undefined,
        detectedMistakes: [],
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
    const systemPrompt =
      'You are an English writing coach. Return strict JSON with rubric, 3 tone rewrites (conversational, concise, professional), change explanations, and detected French/Arabic/Darja L1 transfers.';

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
      return { result: parsed, modelUsed, usedFallback: false };
    }

    const transfer = detectL1TransfersInText(draft);
    const clean = transfer.rewritten.trim() || draft.trim();
    const score = Math.max(30, Math.min(90, 58 - transfer.mistakes.length * 4));
    return {
      modelUsed,
      usedFallback: true,
      result: {
        rubric: {
          overallScore: score,
          assignedCefr: scoreToCefr(score),
          dimensions: {
            intelligibility: Math.min(95, score + 10),
            fluencyAndPacing: score,
            naturalPhrasing: Math.max(30, score - transfer.mistakes.length * 3),
            lexicalGrammarRange: score,
          },
          accentNeutralNote: 'Scored on written clarity and natural phrasing.',
          strengths: ['Submitted draft addressed the prompt'],
          priorityFixes:
            transfer.mistakes.length > 0
              ? [transfer.mistakes[0].label]
              : ['Review tone toggles for tighter phrasing'],
        },
        tones: {
          conversational: { rewrite: clean, summary: 'Natural everyday phrasing.' },
          concise: { rewrite: clean, summary: 'Trimmed for fast reading.' },
          professional: { rewrite: clean, summary: 'Polished workplace register.' },
        },
        explanations: transfer.explanations,
        detectedMistakes: transfer.mistakes,
      },
    };
  }
}
