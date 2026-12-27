# Class Diagram — Cadence Domain, Repositories & Services

```plantuml
@startuml CadenceClassDiagram
skinparam classAttributeIconSize 0

enum SkillType {
  listening
  speaking
  thinking
  writing
}

enum CefrLevel {
  A1
  A2
  B1
  B2
  C1
  C2
}

enum CefrPlusLevel {
  A1
  A2.1
  A2.2
  B1.1
  B1.2
  B2.1
  B2.2
  C1
  C2
}

enum PauseLocation {
  mid_clause
  end_clause
}

enum ActiveChunkStatus {
  queued
  re_elicited
  mastered
}

enum SessionType {
  placement
  daily
  weakness_drill
  level_up_test
}

enum MasteryStatus {
  active
  improving
  resolved
}

enum L1Transfer {
  none
  french
  arabic
  darja
}

enum GradingIssueTag {
  style
  lexical_range
  naturalness
  l1_transfer
  filler_hesitation
  grammar
}

enum WritingTone {
  conversational
  concise
  professional
}

enum TrapSourceEngine {
  darija_l1
  msa_arabic
  french_l2
  co_interference
}

class UserProfile {
  +id: string
  +displayName: string
  +nativeLanguages: string[]
  +interests: string[]
  +preferredTheme: 'light' | 'dark'
  +placementCompleted: boolean
  +dailyGoalMinutes: number
}

class SkillLevel {
  +id: string
  +userId: string
  +skill: SkillType
  +cefrLevel: CefrLevel
  +numericScore: number
  +confidence: number
  +sessionsSinceRetest: number
  +retestThreshold: number
  +consecutiveLowRetests?: number
  +trailingAvgScore?: number | null
  +lastGradedAt: string | null
}

class PauseEvent {
  +startMs: number
  +endMs: number
  +durationMs: number
  +beforeWord: string
  +afterWord: string
  +location?: PauseLocation
  +source?: 'vad' | 'asr'
}

class FluencyMetrics {
  +speechRateSpm: number
  +articulationRateSpm: number
  +meanLengthOfRun: number
  +phonationTimeRatio: number
  +midClausePauseCount: number
  +endClausePauseCount: number
  +midClausePauseRatePerMin: number
  +fillerRatePerMin: number
}

class GradingIssue {
  +quote: string
  +tag: GradingIssueTag
  +rewrite: string
  +explanation: string
  +l1Transfer?: L1Transfer
}

class FocusedWritingRepair {
  +original: string
  +revised: string
  +why: string
  +l1Transfer: L1Transfer
  +feedbackMode: 'direct' | 'indirect'
}

class MistakePattern {
  +id: string
  +userId: string
  +skill: SkillType
  +patternCode: string
  +category: string
  +label: string
  +l1Transfer: L1Transfer
  +occurrences: number
  +cleanStreak: number
  +masteryStatus: MasteryStatus
  +nextProbeAt?: string | null
  +lastCleanAt?: string | null
  +halfLifeDays?: number
  +probeStage?: number
  +obligatoryAttempts?: number
}

class ActiveChunk {
  +id: string
  +userId: string
  +chunkText: string
  +sourceSkill: SkillType
  +sourceTone: WritingTone | null
  +contextNote: string
  +status: ActiveChunkStatus
  +eligibleAfter: string
  +expiresAt: string
  +timesReused: number
}

class ReductionWindow {
  +startSec: number
  +endSec: number
  +writtenForm: string
  +reducedHint: string
  +processLabel: string
  +transcriptSnippet: string
}

class ListeningClip {
  +id: string
  +youtubeVideoId: string
  +title: string
  +startSec: number
  +endSec: number
  +durationSec: number
  +transcriptSource: 'youtube_transcript_api' | 'third_party_api' | 'seeded_mock'
  +wpm: number
  +spm?: number | null
  +lexicalCoverage?: number | null
  +speakerCount?: number
  +reductionWindows?: ReductionWindow[]
  +slangDensityScore: number
  +idiomCount: number
  +verifiedCefr: CefrLevel
  +topicTags: string[]
  +contentHash: string
}

class TrilingualTrap {
  +id: string
  +sourceEngine: TrapSourceEngine
  +badge: string
  +l1Transfer: L1Transfer
  +visualType: 'spatial' | 'timeline' | 'stem' | 'taboo'
  +conceptPrompt: string
  +contrastiveTip: string
}

class LatencyStats {
  +meanMs: number
  +sdMs: number
  +cv: number
  +p75Ms: number
  +accessBand: 'direct_l2' | 'mixed' | 'translation_detour'
}

interface CoachRepository {
  +mode: 'mock' | 'supabase'
  +getProfile(userId: string): Promise<UserProfile | null>
  +updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile>
  +getSkillLevels(userId: string): Promise<SkillLevel[]>
  +commitPlacementAtomic(...): Promise<SkillLevel[]>
  +recordSkillSessionCompletion(...): Promise<SkillLevel>
  +applyLevelUpRetestAtomic(...): Promise<SkillLevel>
  +updateSkillRetestTracking(...): Promise<SkillLevel>
  +getMistakePatterns(userId: string): Promise<MistakePattern[]>
  +upsertMistakePattern(pattern: MistakePattern): Promise<MistakePattern>
  +getActiveChunks(userId: string): Promise<ActiveChunk[]>
  +upsertActiveChunk(chunk: ActiveChunk): Promise<ActiveChunk>
  +markChunkReused(userId: string, chunkId: string): Promise<ActiveChunk | null>
  +checkPromptRedundancy(...): Promise<RedundancyCheckResult>
  +getUnseenListeningClips(...): Promise<ListeningClip[]>
  +upsertListeningClip(clip: ListeningClip): Promise<ListeningClip>
}

class MockCoachRepository implements CoachRepository
class SupabaseCoachRepository implements CoachRepository

class RuntimeServices {
  +mode: 'mock' | 'live'
  +useMocks: boolean
  +repository: CoachRepository
  +llm: LLMAdapter
  +stt: STTAdapter
  +tts: TTSAdapter
  +embeddings: EmbeddingAdapter
  +transcriptProvider: TranscriptProvider
  +grading: AIGradingService
  +youtube: YouTubePipelineService
  +adaptive: AdaptiveEngineService
  +createRuntimeServices(config): RuntimeServices
}

class AIGradingService {
  -llm: LLMAdapter
  -tts: TTSAdapter
  -repository: CoachRepository
  +synthesizeRewrite(nativeRewriteText: string, voiceId?: string): Promise<TTSSynthesisResult>
  +gradePlacement(submission: PlacementSubmission): Promise<PlacementResult>
  +gradeAttempt(input: AttemptGradingInput): Promise<AttemptGradingResult>
  +gradeWriting(draft: string, prompt: string, targetCefr: CefrLevel): Promise<WritingGradingResult>
}

class YouTubePipelineService {
  -transcriptProvider: TranscriptProvider
  -llm: LLMAdapter
  -repository: CoachRepository
  +fetchCandidateVideos(cefr: CefrLevel, interests: string[]): Promise<YouTubeCandidate[]>
  +sliceTranscript(segments: TranscriptSegment[], minSec?: number, maxSec?: number): SlicedTranscript | null
  +estimateWpm(transcriptText: string, durationSec: number): number
  +analyzeSlangDensity(transcriptText: string): SlangDensityResult
  +verifyClipDifficulty(slice: SlicedTranscript, videoMeta: YouTubeCandidate): Promise<ListeningClip>
  +buildClipFromCandidate(...): Promise<ListeningClip>
  +ingestLiveClip(params: LiveClipIngestParams): Promise<LiveClipIngestResult>
  +generateQuestions(clip: ListeningClip, targetCefr: CefrLevel): Promise<CachedQuestionResult>
}

class AdaptiveEngineService {
  -repository: CoachRepository
  -embeddings: EmbeddingAdapter
  -youtube: YouTubePipelineService
  -grading: AIGradingService
  +recordMistakes(userId: string, skill: SkillType, mistakes: DetectedMistake[]): Promise<MistakePattern[]>
  +recordCleanAttempt(userId: string, skill: SkillType, drilledCodes: string[]): Promise<MistakePattern[]>
  +getWeaknessQueue(userId: string): Promise<MistakePattern[]>
  +getDueRetests(userId: string): Promise<SkillLevel[]>
  +isRedundantForUser(...): Promise<RedundancyCheckResult>
  +buildMirrorTaskPrompt(skill: SkillType, cefr: CefrLevel): DailySessionItem
  +buildDailySession(userId: string): Promise<DailySessionPlan>
  +runLevelUpRetest(userId: string, skill: SkillType, submission: RetestSubmission): Promise<LevelUpRetestOutcome>
}

RuntimeServices *-- CoachRepository
RuntimeServices *-- AIGradingService
RuntimeServices *-- YouTubePipelineService
RuntimeServices *-- AdaptiveEngineService
AIGradingService --> CoachRepository
YouTubePipelineService --> CoachRepository
AdaptiveEngineService --> CoachRepository
AdaptiveEngineService --> YouTubePipelineService
AdaptiveEngineService --> AIGradingService
ListeningClip *-- ReductionWindow
@enduml
```
