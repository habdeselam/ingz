export type SkillType = 'listening' | 'speaking' | 'thinking' | 'writing';
export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type CefrPlusLevel =
  'A1' | 'A2.1' | 'A2.2' | 'B1.1' | 'B1.2' | 'B2.1' | 'B2.2' | 'C1' | 'C2';
export type PauseLocation = 'mid_clause' | 'end_clause';
export type ActiveChunkStatus = 'queued' | 're_elicited' | 'mastered';
export type SessionType = 'placement' | 'daily' | 'weakness_drill' | 'level_up_test';
export type SessionStatus = 'in_progress' | 'completed' | 'abandoned';
export type MasteryStatus = 'active' | 'improving' | 'resolved';
export type L1Transfer = 'none' | 'french' | 'arabic' | 'darja';
export type GradingIssueTag =
  'style' | 'lexical_range' | 'naturalness' | 'l1_transfer' | 'filler_hesitation' | 'grammar';

export interface GradingIssue {
  quote: string;
  tag: GradingIssueTag;
  rewrite: string;
  explanation: string;
  l1Transfer?: L1Transfer;
}
export type QuestionType = 'implicit_inference' | 'speaker_attitude' | 'implied_consequence';
export type WritingTone = 'conversational' | 'concise' | 'professional';
export type ThemeMode = 'light' | 'dark';

export interface UserProfile {
  id: string;
  displayName: string;
  nativeLanguages: string[];
  interests: string[];
  preferredTheme: ThemeMode;
  placementCompleted: boolean;
  dailyGoalMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface SkillLevel {
  id: string;
  userId: string;
  skill: SkillType;
  cefrLevel: CefrLevel;
  numericScore: number;
  confidence: number;
  sessionsSinceRetest: number;
  retestThreshold: number;
  consecutiveLowRetests?: number;
  trailingAvgScore?: number | null;
  lastGradedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PauseEvent {
  startMs: number;
  endMs: number;
  durationMs: number;
  beforeWord: string;
  afterWord: string;
  location?: PauseLocation;
  source?: 'vad' | 'asr';
}

export interface FluencyMetrics {
  speechRateSpm: number;
  articulationRateSpm: number;
  meanLengthOfRun: number;
  phonationTimeRatio: number;
  midClausePauseCount: number;
  endClausePauseCount: number;
  midClausePauseRatePerMin: number;
  fillerRatePerMin: number;
}

export interface WordTimestamp {
  word: string;
  startMs: number;
  endMs: number;
  isFiller: boolean;
}

export interface RubricDimensions {
  intelligibility: number;
  fluencyAndPacing: number;
  naturalPhrasing: number;
  lexicalGrammarRange: number;
}

export interface RubricResult {
  overallScore: number;
  assignedCefr: CefrLevel;
  dimensions: RubricDimensions;
  accentNeutralNote: string;
  strengths: string[];
  priorityFixes: string[];
}

export interface DetectedMistake {
  patternCode: string;
  skill: SkillType;
  category: string;
  label: string;
  l1Transfer: L1Transfer;
  badExample: string;
  goodExample: string;
  explanation: string;
}

export interface HighlightedSpan {
  phrase: string;
  reason: string;
  l1Transfer: L1Transfer;
}

export interface LatencyAssessment {
  band: 'instinctive' | 'translation_drag' | 'l1_bottleneck';
  label: string;
  coachingTip: string;
}

export interface AttemptGradingResult {
  evidenceQuotes?: string[];
  criterionRationales?: Record<string, string>;
  c1Markers?: string[];
  unscorableReason?: string | null;
  fluencyMetrics?: FluencyMetrics;
  rubric: RubricResult;
  nativeRewrite: string;
  naturalRewrite?: string;
  issues?: GradingIssue[];
  highlightedSpans: HighlightedSpan[];
  latencyAssessment?: LatencyAssessment;
  detectedMistakes: DetectedMistake[];
}

export interface DiffToken {
  type: 'unchanged' | 'removed' | 'added';
  value: string;
}

export interface WritingChangeExplanation {
  original: string;
  revised: string;
  why: string;
  l1Transfer: L1Transfer;
}

export interface FocusedWritingRepair extends WritingChangeExplanation {
  feedbackMode: 'direct' | 'indirect';
}

export interface WritingToneOutput {
  rewrite: string;
  summary: string;
  suggestedChunk?: string;
}

export interface WritingGradingResult {
  evidenceQuotes?: string[];
  criterionRationales?: Record<string, string>;
  c1Markers?: string[];
  unscorableReason?: string | null;
  rubric: RubricResult;
  tones: Record<WritingTone, WritingToneOutput>;
  explanations: WritingChangeExplanation[];
  focusedRepairs?: FocusedWritingRepair[];
  issues?: GradingIssue[];
  detectedMistakes: DetectedMistake[];
}

export interface PlacementSkillGrade {
  cefrLevel: CefrLevel;
  numericScore: number;
  confidence: number;
  rationale: string;
}

export interface PlacementResult {
  overallSummary: string;
  skills: Record<SkillType, PlacementSkillGrade>;
  detectedMistakes: DetectedMistake[];
}

export interface TranscriptSegment {
  text: string;
  startSec: number;
  durationSec: number;
}

export interface ReductionWindow {
  startSec: number;
  endSec: number;
  writtenForm: string;
  reducedHint: string;
  processLabel: string;
  transcriptSnippet: string;
}

export interface YouTubeChannel {
  id: string;
  channelId: string;
  title: string;
  topicTags: string[];
  accentRegion: string;
  baseCefrHint: CefrLevel;
  focusSummary?: string;
}

export interface YouTubePlaylist {
  id: string;
  playlistId: string;
  channelId: string | null;
  title: string;
  channelTitle: string;
  cefrLevel: CefrLevel;
  accentRegion: string;
  topicTags: string[];
  focusSummary: string;
  videoCount: number;
}

export interface CatalogListeningVideo {
  id: string;
  playlistId: string;
  playlistTitle: string | null;
  youtubeVideoId: string;
  title: string;
  speakerLabel: string;
  accentRegion: string;
  cefrLevel: CefrLevel;
  sourceDurationSec: number;
  publishedAt: string;
  topicTags: string[];
}

export interface ListeningClip {
  id: string;
  youtubeVideoId: string;
  title: string;
  speakerLabel: string;
  accentRegion: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  sourceDurationSec?: number | null;
  publishedAt?: string | null;
  playlistId?: string | null;
  playlistTitle?: string | null;
  transcriptText: string;
  transcriptSegments: TranscriptSegment[];
  transcriptSource: 'youtube_transcript_api' | 'third_party_api' | 'seeded_mock';
  wpm: number;
  spm?: number | null;
  lexicalCoverage?: number | null;
  speakerCount?: number;
  reductionWindows?: ReductionWindow[];
  slangDensityScore: number;
  idiomCount: number;
  verifiedCefr: CefrLevel;
  topicTags: string[];
  contentHash: string;
}

export interface ImplicitQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface ListeningDifficultyVerification {
  wpm: number;
  slangDensityScore: number;
  idiomCount: number;
  idiomsFound: string[];
  verifiedCefr: CefrLevel;
  rationale: string;
}

export interface ListeningQuestion {
  id: string;
  clipId: string;
  targetCefr: CefrLevel;
  cacheHash: string;
  questions: ImplicitQuestion[];
  summaryPrompt: string;
  modelUsed: string;
}

export interface DailySessionItem {
  skill: SkillType;
  itemKind: 'clip' | 'prompt';
  itemKey: string;
  title: string;
  promptText: string;
  targetCefr: CefrLevel;
  topicTags: string[];
  targetedMistakes: string[];
  clipId?: string;
}

export interface DailySessionPlan {
  sessionId: string;
  userId: string;
  generatedAt: string;
  dueRetestSkills: SkillType[];
  targetedMistakeCodes: string[];
  items: DailySessionItem[];
}

export interface PracticeSession {
  id: string;
  userId: string;
  sessionType: SessionType;
  status: SessionStatus;
  targetSkills: SkillType[];
  planJson: DailySessionPlan | Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
}

export interface SessionAttempt {
  id: string;
  sessionId: string;
  userId: string;
  skill: SkillType;
  clipId: string | null;
  promptText: string;
  promptItemKey: string;
  userResponseText: string | null;
  audioStoragePath: string | null;
  transcriptText: string | null;
  fillerCount: number;
  pauseEvents: PauseEvent[];
  responseLatencyMs: number | null;
  durationMs: number | null;
  selectedTone: WritingTone | null;
  rubricJson: RubricResult;
  diffJson: DiffToken[] | null;
  nativeRewrite: string | null;
  assignedCefr: CefrLevel | null;
  numericScore: number | null;
  modelUsed: string | null;
  createdAt: string;
}

export interface MistakePattern {
  id: string;
  userId: string;
  skill: SkillType;
  patternCode: string;
  category: string;
  label: string;
  l1Transfer: L1Transfer;
  badExample: string;
  goodExample: string;
  explanation: string;
  occurrences: number;
  cleanStreak: number;
  masteryStatus: MasteryStatus;
  lastSeenAt: string;
  resolvedAt: string | null;
  nextProbeAt?: string | null;
  lastCleanAt?: string | null;
  halfLifeDays?: number;
  probeStage?: number;
  obligatoryAttempts?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveChunk {
  id: string;
  userId: string;
  chunkText: string;
  sourceSkill: SkillType;
  sourceTone: WritingTone | null;
  contextNote: string;
  status: ActiveChunkStatus;
  eligibleAfter: string;
  expiresAt: string;
  timesReused: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserSeenItem {
  id: string;
  userId: string;
  skill: SkillType;
  itemKind: 'clip' | 'prompt';
  itemKey: string;
  clipId: string | null;
  topicSignature: string;
  embedding: number[];
  seenAt: string;
}

export interface TTSCacheEntry {
  cacheHash: string;
  normalizedText: string;
  voiceId: string;
  storagePath: string;
  durationMs: number;
  createdAt: string;
}
