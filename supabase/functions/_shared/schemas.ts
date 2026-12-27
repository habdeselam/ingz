import { z } from 'zod';

export type ServerModelTier = 'FAST_MODEL' | 'EVAL_MODEL';

export const GradeModeSchema = z.enum([
  'placement',
  'daily_drill',
  'writing_diff',
  'slang_check',
  'attempt',
  'writing',
  'listening_questions',
  'listening_verify',
]);

export const SessionTypeEdgeSchema = z.enum([
  'placement',
  'daily',
  'weakness_drill',
  'level_up_test',
]);

/**
 * Strictly rejects unknown fields (e.g. client-supplied `model`) and bounds prompt length
 * to prevent token-spend abuse.
 */
export const GradeAttemptRequestSchema = z
  .object({
    task: GradeModeSchema,
    sessionType: SessionTypeEdgeSchema.optional(),
    systemPrompt: z.string().min(4).max(4000),
    userPrompt: z.string().min(2).max(16000),
    repairAttempt: z.number().int().min(0).max(2).optional(),
  })
  .strict();

export type GradeAttemptRequest = z.infer<typeof GradeAttemptRequestSchema>;

/**
 * Resolves model tier strictly server-side — never trusts a client-supplied model name.
 */
export function resolveServerTier(
  task: GradeAttemptRequest['task'],
  sessionType?: GradeAttemptRequest['sessionType'],
): ServerModelTier {
  if (task === 'placement' || sessionType === 'placement' || sessionType === 'level_up_test') {
    return 'EVAL_MODEL';
  }
  return 'FAST_MODEL';
}

const CefrSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const ScoreSchema = z.number().finite().min(0).max(100);
const L1Schema = z.enum(['none', 'french', 'arabic', 'darja']);

const RubricSchema = z.object({
  overallScore: ScoreSchema,
  assignedCefr: CefrSchema,
  dimensions: z.object({
    intelligibility: ScoreSchema,
    fluencyAndPacing: ScoreSchema,
    naturalPhrasing: ScoreSchema,
    lexicalGrammarRange: ScoreSchema,
  }),
  accentNeutralNote: z.string().min(1),
  strengths: z.array(z.string().min(1)).min(1),
  priorityFixes: z.array(z.string().min(1)).min(1),
});

const DetectedMistakeEdgeSchema = z.object({
  patternCode: z.string().min(2).max(80),
  skill: z.enum(['listening', 'speaking', 'thinking', 'writing']),
  category: z.string().min(2),
  label: z.string().min(2),
  l1Transfer: L1Schema,
  badExample: z.string().min(1),
  goodExample: z.string().min(1),
  explanation: z.string().min(4),
});

export const PlacementOutputSchema = z.object({
  overallSummary: z.string().min(5),
  skills: z.object({
    listening: z.object({
      cefrLevel: CefrSchema,
      numericScore: ScoreSchema,
      confidence: z.number().finite().min(0).max(1),
      rationale: z.string().min(3),
    }),
    speaking: z.object({
      cefrLevel: CefrSchema,
      numericScore: ScoreSchema,
      confidence: z.number().finite().min(0).max(1),
      rationale: z.string().min(3),
    }),
    thinking: z.object({
      cefrLevel: CefrSchema,
      numericScore: ScoreSchema,
      confidence: z.number().finite().min(0).max(1),
      rationale: z.string().min(3),
    }),
    writing: z.object({
      cefrLevel: CefrSchema,
      numericScore: ScoreSchema,
      confidence: z.number().finite().min(0).max(1),
      rationale: z.string().min(3),
    }),
  }),
  detectedMistakes: z.array(DetectedMistakeEdgeSchema),
});

export const AttemptOutputSchema = z.object({
  rubric: RubricSchema,
  nativeRewrite: z.string().min(1),
  highlightedSpans: z.array(
    z.object({
      phrase: z.string().min(1),
      reason: z.string().min(2),
      l1Transfer: L1Schema,
    }),
  ),
  latencyAssessment: z
    .object({
      band: z.enum(['instinctive', 'translation_drag', 'l1_bottleneck']),
      label: z.string().min(1),
      coachingTip: z.string().min(1),
    })
    .optional(),
  detectedMistakes: z.array(DetectedMistakeEdgeSchema),
});

export const WritingOutputSchema = z.object({
  rubric: RubricSchema,
  tones: z.object({
    conversational: z.object({ rewrite: z.string().min(1), summary: z.string().min(2) }),
    concise: z.object({ rewrite: z.string().min(1), summary: z.string().min(2) }),
    professional: z.object({ rewrite: z.string().min(1), summary: z.string().min(2) }),
  }),
  explanations: z.array(
    z.object({
      original: z.string().min(1),
      revised: z.string().min(1),
      why: z.string().min(3),
      l1Transfer: L1Schema,
    }),
  ),
  detectedMistakes: z.array(DetectedMistakeEdgeSchema),
});

export const ListeningQuestionsOutputSchema = z.object({
  difficultyVerification: z.object({
    wpm: z.number().int().min(40).max(300),
    slangDensityScore: z.number().min(0).max(1),
    idiomCount: z.number().int().min(0),
    idiomsFound: z.array(z.string()),
    verifiedCefr: CefrSchema,
    rationale: z.string().min(5),
  }),
  questions: z
    .array(
      z.object({
        id: z.string().min(1),
        type: z.enum(['implicit_inference', 'speaker_attitude', 'implied_consequence']),
        prompt: z.string().min(8),
        options: z.tuple([
          z.string().min(1),
          z.string().min(1),
          z.string().min(1),
          z.string().min(1),
        ]),
        correctIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(5),
      }),
    )
    .min(2)
    .max(5),
  summaryPrompt: z.string().min(8),
});

export const SlangCheckOutputSchema = z.object({
  slangDensityScore: z.number().min(0).max(1),
  idiomCount: z.number().int().min(0),
  idiomsFound: z.array(z.string()),
  verifiedCefr: CefrSchema,
  rationale: z.string().min(4),
});

export function validateGradeOutput(
  task: GradeAttemptRequest['task'],
  rawContent: string,
): { ok: true; normalizedJson: string } | { ok: false } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    return { ok: false };
  }

  const schema =
    task === 'placement'
      ? PlacementOutputSchema
      : task === 'writing' || task === 'writing_diff'
        ? WritingOutputSchema
        : task === 'listening_questions'
          ? ListeningQuestionsOutputSchema
          : task === 'slang_check' || task === 'listening_verify'
            ? SlangCheckOutputSchema
            : AttemptOutputSchema;

  const check = schema.safeParse(parsed);
  if (!check.success) {
    return { ok: false };
  }
  return { ok: true, normalizedJson: JSON.stringify(check.data) };
}

// ============================================================================
// Round 3 Edge Function Schemas (embed, stt-transcribe, tts-synthesize, youtube-pipeline)
// ============================================================================

export const EmbedRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(8000),
  })
  .strict();

export const EmbedResponseSchema = z
  .object({
    embedding: z.array(z.number().finite()).length(384),
  })
  .strict();

export const SafeAudioPathSchema = z
  .string()
  .min(6)
  .max(256)
  .refine((value) => !value.includes('..'), { message: 'Path traversal is forbidden.' })
  .refine((value) => /^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.(mp4|webm|ogg|wav)$/i.test(value), {
    message: 'audio_path must match {userId}/{attempt}.{ext}',
  });

export const SttRequestSchema = z
  .object({
    audio_path: SafeAudioPathSchema,
    language: z.enum(['en']).optional().default('en'),
  })
  .strict();

export const TtsRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(2000),
    voice: z.string().trim().min(2).max(80).optional().default('alloy'),
  })
  .strict();

export const YoutubePipelineRequestSchema = z
  .object({
    channel_ids: z
      .array(z.string().regex(/^UC[A-Za-z0-9_-]{22}$/))
      .max(10)
      .optional(),
    interest: z.string().trim().min(2).max(60).optional(),
    target_cefr: CefrSchema.optional(),
    video_id: z
      .string()
      .regex(/^[A-Za-z0-9_-]{11}$/)
      .optional(),
    max_candidates: z.number().int().min(1).max(10).optional().default(3),
  })
  .strict();

