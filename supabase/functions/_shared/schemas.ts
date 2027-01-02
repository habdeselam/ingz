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
  'speaking_prompt',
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
export const GradingIssueTagSchema = z.enum([
  'style',
  'lexical_range',
  'naturalness',
  'l1_transfer',
  'filler_hesitation',
  'grammar',
]);

export const GradingIssueSchema = z.object({
  quote: z.string().min(1),
  tag: GradingIssueTagSchema,
  rewrite: z.string().min(1),
  explanation: z.string().min(3),
  l1Transfer: L1Schema.optional().default('none'),
});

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
  evidenceQuotes: z.array(z.string()).optional(),
  criterionRationales: z.record(z.string(), z.string()).optional(),
  c1Markers: z.array(z.string()).optional(),
  unscorableReason: z.string().nullable().optional(),
  rubric: RubricSchema,
  nativeRewrite: z.string().min(1),
  naturalRewrite: z.string().min(1).optional(),
  issues: z.array(GradingIssueSchema).optional(),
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
  evidenceQuotes: z.array(z.string()).optional(),
  criterionRationales: z.record(z.string(), z.string()).optional(),
  c1Markers: z.array(z.string()).optional(),
  unscorableReason: z.string().nullable().optional(),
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
  issues: z.array(GradingIssueSchema).optional(),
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

export const SpeakingPromptOutputSchema = z.object({
  prompt: z.string().min(12).max(400),
  angleLabel: z.string().min(2).max(48),
  talkingPoints: z.array(z.string().min(3).max(120)).min(2).max(4),
});

export function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function buildSchemaPromptAppendix(task: GradeAttemptRequest['task']): string {
  if (task === 'placement') {
    return [
      'Return ONLY strict valid JSON (no markdown fences) with this exact camelCase shape:',
      '{"overallSummary":"string","skills":{"listening":{"cefrLevel":"A1|A2|B1|B2|C1|C2","numericScore":0,"confidence":0.8,"rationale":"string"},"speaking":{"cefrLevel":"A1|A2|B1|B2|C1|C2","numericScore":0,"confidence":0.8,"rationale":"string"},"thinking":{"cefrLevel":"A1|A2|B1|B2|C1|C2","numericScore":0,"confidence":0.8,"rationale":"string"},"writing":{"cefrLevel":"A1|A2|B1|B2|C1|C2","numericScore":0,"confidence":0.8,"rationale":"string"}},"detectedMistakes":[{"patternCode":"snake_case","skill":"listening|speaking|thinking|writing","category":"string","label":"string","l1Transfer":"none|french|arabic|darja","badExample":"string","goodExample":"string","explanation":"string"}]}',
      'numericScore is 0-100, confidence is 0-1. Keep rationales blunt and evidence-based; never flatter A1-B2 responses.',
    ].join(' ');
  }
  if (task === 'writing' || task === 'writing_diff') {
    return [
      'Return ONLY strict valid JSON (no markdown fences) with this exact camelCase shape:',
      '{"rubric":{"overallScore":0,"assignedCefr":"A1|A2|B1|B2|C1|C2","dimensions":{"intelligibility":0,"fluencyAndPacing":0,"naturalPhrasing":0,"lexicalGrammarRange":0},"accentNeutralNote":"string","strengths":["string"],"priorityFixes":["string"]},"tones":{"conversational":{"rewrite":"string","summary":"string"},"concise":{"rewrite":"string","summary":"string"},"professional":{"rewrite":"string","summary":"string"}},"explanations":[{"original":"string","revised":"string","why":"string","l1Transfer":"none|french|arabic|darja"}],"issues":[{"quote":"string","tag":"style|lexical_range|naturalness|l1_transfer|filler_hesitation|grammar","rewrite":"string","explanation":"string","l1Transfer":"none|french|arabic|darja"}],"detectedMistakes":[{"patternCode":"snake_case","skill":"writing","category":"string","label":"string","l1Transfer":"none|french|arabic|darja","badExample":"string","goodExample":"string","explanation":"string"}]}',
      'All rubric scores are 0-100. For A1-B2 drafts, `issues` and `explanations` must NEVER be empty even if grammar has 0 errors.',
    ].join(' ');
  }
  if (task === 'listening_questions') {
    return [
      'Return ONLY strict valid JSON (no markdown fences) with this exact camelCase shape:',
      '{"difficultyVerification":{"wpm":140,"slangDensityScore":0.2,"idiomCount":1,"idiomsFound":["string"],"verifiedCefr":"A1|A2|B1|B2|C1|C2","rationale":"string"},"questions":[{"id":"q1","type":"implicit_inference|speaker_attitude|implied_consequence","prompt":"string","options":["A","B","C","D"],"correctIndex":0,"explanation":"string"}],"summaryPrompt":"string"}',
      'Include 2 to 5 questions; each options array must have exactly 4 strings; wpm is integer 40-300; slangDensityScore is 0-1; correctIndex is 0-3.',
    ].join(' ');
  }
  if (task === 'slang_check' || task === 'listening_verify') {
    return [
      'Return ONLY strict valid JSON (no markdown fences) with this exact camelCase shape:',
      '{"slangDensityScore":0.2,"idiomCount":1,"idiomsFound":["string"],"verifiedCefr":"A1|A2|B1|B2|C1|C2","rationale":"string"}',
      'slangDensityScore is 0-1; idiomCount is non-negative integer.',
    ].join(' ');
  }
  if (task === 'speaking_prompt') {
    return [
      'Return ONLY strict valid JSON (no markdown fences) with this exact camelCase shape:',
      '{"prompt":"string","angleLabel":"string","talkingPoints":["string","string","string"]}',
      'prompt is 12-400 chars, natural and engaging for ages 18-30. angleLabel is 2-48 chars. talkingPoints has 3 crisp cues (3-7 words each).',
    ].join(' ');
  }
  return [
    'Return ONLY strict valid JSON (no markdown fences) with this exact Rationale-First camelCase shape:',
    '{"evidenceQuotes":["verbatim quote"],"criterionRationales":{"lexical":"string","fluency":"string","naturalness":"string","grammar":"string"},"c1Markers":["verbatim C1 phrase"],"rubric":{"overallScore":0,"assignedCefr":"A1|A2|B1|B2|C1|C2","dimensions":{"intelligibility":0,"fluencyAndPacing":0,"naturalPhrasing":0,"lexicalGrammarRange":0},"accentNeutralNote":"string","strengths":["string"],"priorityFixes":["string"]},"nativeRewrite":"string","naturalRewrite":"string","issues":[{"quote":"string","tag":"style|lexical_range|naturalness|l1_transfer|filler_hesitation|grammar","rewrite":"string","explanation":"string","l1Transfer":"none|french|arabic|darja"}],"highlightedSpans":[{"phrase":"string","reason":"string","l1Transfer":"none|french|arabic|darja"}],"latencyAssessment":{"band":"instinctive|translation_drag|l1_bottleneck","label":"string","coachingTip":"string"},"detectedMistakes":[{"patternCode":"snake_case","skill":"listening|speaking|thinking|writing","category":"string","label":"string","l1Transfer":"none|french|arabic|darja","badExample":"string","goodExample":"string","explanation":"string"}]}',
    'All rubric scores are 0-100; emit evidenceQuotes, criterionRationales, and c1Markers BEFORE rubric scores; omit latencyAssessment when responseLatencyMs is null. For A1-B2 responses, `issues` and `naturalRewrite`/`nativeRewrite` must NEVER be empty even when grammar is 100% correct.',
  ].join(' ');
}

export function validateGradeOutput(
  task: GradeAttemptRequest['task'],
  rawContent: string,
): { ok: true; normalizedJson: string } | { ok: false } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFences(rawContent));
  } catch {
    return { ok: false };
  }

  // Normalize nativeRewrite <-> naturalRewrite alias before Zod validation on attempt tasks
  if (
    (task === 'attempt' || task === 'daily_drill') &&
    parsed !== null &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed)
  ) {
    const obj = parsed as Record<string, unknown>;
    const nativeVal = typeof obj.nativeRewrite === 'string' ? obj.nativeRewrite.trim() : '';
    const naturalVal = typeof obj.naturalRewrite === 'string' ? obj.naturalRewrite.trim() : '';
    if (!nativeVal && naturalVal) {
      obj.nativeRewrite = naturalVal;
    } else if (nativeVal && !naturalVal) {
      obj.naturalRewrite = nativeVal;
    }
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
            : task === 'speaking_prompt'
              ? SpeakingPromptOutputSchema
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
    voice: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{2,80}$/, 'voice contains invalid characters.')
      .optional()
      .default('alloy'),
  })
  .strict();

export const YoutubePipelineRequestSchema = z
  .object({
    action: z.enum(['fetch_clip', 'sync_playlists']).optional().default('fetch_clip'),
    force_sync: z.boolean().optional().default(false),
    channel_ids: z
      .array(z.string().regex(/^UC[A-Za-z0-9_-]{22}$/))
      .max(10)
      .optional(),
    playlist_ids: z
      .array(z.string().regex(/^(PL|UU)[A-Za-z0-9_-]{10,48}$/))
      .max(10)
      .optional(),
    interest: z.string().trim().min(2).max(60).optional(),
    target_cefr: CefrSchema.optional(),
    video_id: z
      .string()
      .regex(/^[A-Za-z0-9_-]{11}$/)
      .optional(),
    exclude_video_ids: z
      .array(z.string().regex(/^[A-Za-z0-9_-]{11}$/))
      .max(25)
      .optional(),
    max_candidates: z.number().int().min(1).max(10).optional().default(3),
  })
  .strict();

