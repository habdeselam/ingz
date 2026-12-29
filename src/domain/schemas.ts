import { z } from 'zod';

export const SkillTypeSchema = z.enum(['listening', 'speaking', 'thinking', 'writing']);
export const CefrLevelSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
export const L1TransferSchema = z.enum(['none', 'french', 'arabic', 'darja']);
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
  l1Transfer: L1TransferSchema.optional().default('none'),
});
export const WritingToneSchema = z.enum(['conversational', 'concise', 'professional']);
export const QuestionTypeSchema = z.enum([
  'implicit_inference',
  'speaker_attitude',
  'implied_consequence',
]);

export const ScoreSchema = z.number().finite().min(0).max(100);

export const RubricDimensionsSchema = z.object({
  intelligibility: ScoreSchema,
  fluencyAndPacing: ScoreSchema,
  naturalPhrasing: ScoreSchema,
  lexicalGrammarRange: ScoreSchema,
});

export const RubricResultSchema = z.object({
  overallScore: ScoreSchema,
  assignedCefr: CefrLevelSchema,
  dimensions: RubricDimensionsSchema,
  accentNeutralNote: z.string().min(1),
  strengths: z.array(z.string().min(1)).min(1),
  priorityFixes: z.array(z.string().min(1)).min(1),
});

export const DetectedMistakeSchema = z.object({
  patternCode: z.string().min(2).max(80),
  skill: SkillTypeSchema,
  category: z.string().min(2),
  label: z.string().min(2),
  l1Transfer: L1TransferSchema,
  badExample: z.string().min(1),
  goodExample: z.string().min(1),
  explanation: z.string().min(4),
});

export const HighlightedSpanSchema = z.object({
  phrase: z.string().min(1),
  reason: z.string().min(2),
  l1Transfer: L1TransferSchema,
});

export const LatencyAssessmentSchema = z.object({
  band: z.enum(['instinctive', 'translation_drag', 'l1_bottleneck']),
  label: z.string().min(1),
  coachingTip: z.string().min(1),
});

export const FluencyMetricsSchema = z.object({
  speechRateSpm: z.number().finite().min(0),
  articulationRateSpm: z.number().finite().min(0),
  meanLengthOfRun: z.number().finite().min(0),
  phonationTimeRatio: z.number().finite().min(0).max(1),
  midClausePauseCount: z.number().int().min(0),
  endClausePauseCount: z.number().int().min(0),
  midClausePauseRatePerMin: z.number().finite().min(0),
  fillerRatePerMin: z.number().finite().min(0),
});

export const AttemptGradingResultSchema = z.object({
  evidenceQuotes: z.array(z.string()).optional(),
  criterionRationales: z.record(z.string(), z.string()).optional(),
  c1Markers: z.array(z.string()).optional(),
  unscorableReason: z.string().nullable().optional(),
  fluencyMetrics: FluencyMetricsSchema.optional(),
  rubric: RubricResultSchema,
  nativeRewrite: z.string().min(1),
  naturalRewrite: z.string().min(1).optional(),
  issues: z.array(GradingIssueSchema).optional(),
  highlightedSpans: z.array(HighlightedSpanSchema),
  latencyAssessment: LatencyAssessmentSchema.optional(),
  detectedMistakes: z.array(DetectedMistakeSchema),
});

export const WritingChangeExplanationSchema = z.object({
  original: z.string().min(1),
  revised: z.string().min(1),
  why: z.string().min(3),
  l1Transfer: L1TransferSchema,
});

export const FocusedWritingRepairSchema = WritingChangeExplanationSchema.extend({
  feedbackMode: z.enum(['direct', 'indirect']),
});

export const WritingToneOutputSchema = z.object({
  rewrite: z.string().min(1),
  summary: z.string().min(2),
  suggestedChunk: z.string().optional(),
});

export const WritingGradingResultSchema = z.object({
  evidenceQuotes: z.array(z.string()).optional(),
  criterionRationales: z.record(z.string(), z.string()).optional(),
  c1Markers: z.array(z.string()).optional(),
  unscorableReason: z.string().nullable().optional(),
  rubric: RubricResultSchema,
  tones: z.object({
    conversational: WritingToneOutputSchema,
    concise: WritingToneOutputSchema,
    professional: WritingToneOutputSchema,
  }),
  explanations: z.array(WritingChangeExplanationSchema),
  focusedRepairs: z.array(FocusedWritingRepairSchema).optional(),
  issues: z.array(GradingIssueSchema).optional(),
  detectedMistakes: z.array(DetectedMistakeSchema),
});

export const PlacementSkillGradeSchema = z.object({
  cefrLevel: CefrLevelSchema,
  numericScore: ScoreSchema,
  confidence: z.number().finite().min(0).max(1),
  rationale: z.string().min(3),
});

export const PlacementResultSchema = z.object({
  overallSummary: z.string().min(5),
  skills: z.object({
    listening: PlacementSkillGradeSchema,
    speaking: PlacementSkillGradeSchema,
    thinking: PlacementSkillGradeSchema,
    writing: PlacementSkillGradeSchema,
  }),
  detectedMistakes: z.array(DetectedMistakeSchema),
});

export const ImplicitQuestionSchema = z.object({
  id: z.string().min(1),
  type: QuestionTypeSchema,
  prompt: z.string().min(8),
  options: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1), z.string().min(1)]),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(5),
});

export const ListeningDifficultyVerificationSchema = z.object({
  wpm: z.number().int().min(40).max(300),
  spm: z.number().int().min(60).max(450).optional(),
  lexicalCoverage: z.number().min(0).max(1).optional(),
  speakerCount: z.number().int().min(1).optional(),
  slangDensityScore: z.number().min(0).max(1),
  idiomCount: z.number().int().min(0),
  idiomsFound: z.array(z.string()),
  verifiedCefr: CefrLevelSchema,
  rationale: z.string().min(5),
});

export const ListeningQuestionsResponseSchema = z.object({
  difficultyVerification: ListeningDifficultyVerificationSchema,
  questions: z.array(ImplicitQuestionSchema).min(2).max(5),
  summaryPrompt: z.string().min(8),
});

export const DailySessionItemSchema = z.object({
  skill: SkillTypeSchema,
  itemKind: z.enum(['clip', 'prompt']),
  itemKey: z.string().min(3),
  title: z.string().min(2),
  promptText: z.string().min(5),
  targetCefr: CefrLevelSchema,
  topicTags: z.array(z.string()),
  targetedMistakes: z.array(z.string()),
  clipId: z.string().optional(),
});

export const DailySessionPlanSchema = z.object({
  sessionId: z.string().min(1),
  userId: z.string().min(1),
  generatedAt: z.string().min(10),
  dueRetestSkills: z.array(SkillTypeSchema),
  targetedMistakeCodes: z.array(z.string()),
  items: z.array(DailySessionItemSchema).min(1),
});

export const YouTubeVideoIdSchema = z.string().regex(/^[A-Za-z0-9_-]{11}$/);

export const SpeakingPromptOutputSchema = z.object({
  prompt: z.string().min(12).max(400),
  angleLabel: z.string().min(2).max(48),
  talkingPoints: z.array(z.string().min(3).max(120)).min(2).max(4),
});
