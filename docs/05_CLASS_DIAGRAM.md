# Class Diagram — Cadence Domain & Services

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

enum WritingTone {
  conversational
  concise
  professional
}

class UserProfile {
  +id: string
  +displayName: string
  +nativeLanguages: string[]
  +interests: string[]
  +preferredTheme: 'light' | 'dark'
  +placementCompleted: boolean
  +dailyGoalMinutes: number
  +createdAt: string
  +updatedAt: string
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
  +lastGradedAt: string | null
}

class PracticeSession {
  +id: string
  +userId: string
  +sessionType: SessionType
  +status: 'in_progress' | 'completed' | 'abandoned'
  +targetSkills: SkillType[]
  +planJson: DailySessionPlan | Record<string, unknown>
  +startedAt: string
  +completedAt: string | null
}

class SessionAttempt {
  +id: string
  +sessionId: string
  +userId: string
  +skill: SkillType
  +clipId: string | null
  +promptText: string
  +promptItemKey: string
  +userResponseText: string | null
  +audioStoragePath: string | null
  +transcriptText: string | null
  +fillerCount: number
  +pauseEvents: PauseEvent[]
  +responseLatencyMs: number | null
  +durationMs: number | null
  +selectedTone: WritingTone | null
  +rubricJson: RubricResult
  +diffJson: WritingDiffResult | null
  +nativeRewrite: string | null
  +assignedCefr: CefrLevel | null
  +numericScore: number | null
  +modelUsed: string | null
  +createdAt: string
}

class MistakePattern {
  +id: string
  +userId: string
  +skill: SkillType
  +patternCode: string
  +category: string
  +label: string
  +l1Transfer: L1Transfer
  +badExample: string
  +goodExample: string
  +explanation: string
  +occurrences: number
  +cleanStreak: number
  +masteryStatus: MasteryStatus
  +lastSeenAt: string
  +resolvedAt: string | null
}

class ListeningClip {
  +id: string
  +youtubeVideoId: string
  +title: string
  +speakerLabel: string
  +accentRegion: string
  +startSec: number
  +endSec: number
  +durationSec: number
  +transcriptText: string
  +transcriptSegments: TranscriptSegment[]
  +transcriptSource: 'youtube_transcript_api' | 'third_party_api' | 'seeded_mock'
  +wpm: number
  +slangDensityScore: number
  +idiomCount: number
  +verifiedCefr: CefrLevel
  +topicTags: string[]
  +contentHash: string
}

class ListeningQuestion {
  +id: string
  +clipId: string
  +targetCefr: CefrLevel
  +cacheHash: string
  +questions: ImplicitQuestion[]
  +summaryPrompt: string
  +modelUsed: string
}

class UserSeenItem {
  +id: string
  +userId: string
  +skill: SkillType
  +itemKind: 'clip' | 'prompt'
  +itemKey: string
  +clipId: string | null
  +topicSignature: string
  +embedding: number[]
  +seenAt: string
}

interface LLMAdapter {
  +completeJson(req: LLMJsonRequest): Promise<string>
}

interface STTAdapter {
  +transcribe(input: STTInput): Promise<STTTranscriptResult>
}

interface TTSAdapter {
  +synthesize(text: string, voiceId?: string): Promise<TTSSynthesisResult>
}

interface TranscriptProvider {
  +fetchTranscript(videoId: string): Promise<TranscriptSegment[]>
}

interface EmbeddingAdapter {
  +embed(text: string): Promise<number[]>
}

class AIGradingService {
  -llm: LLMAdapter
  -tts: TTSAdapter
  +gradePlacement(submission: PlacementSubmission): Promise<PlacementResult>
  +gradeAttempt(input: AttemptGradingInput): Promise<AttemptGradingResult>
  +gradeWriting(draft: string, prompt: string, targetCefr: CefrLevel): Promise<WritingGradingResult>
  +synthesizeRewrite(nativeRewriteText: string, voiceId?: string): Promise<TTSSynthesisResult>
}

class YouTubePipelineService {
  -transcriptProvider: TranscriptProvider
  -llm: LLMAdapter
  +fetchCandidateVideos(cefr: CefrLevel, interests: string[]): Promise<YouTubeCandidate[]>
  +sliceTranscript(segments: TranscriptSegment[], minSec?: number, maxSec?: number): SlicedTranscript | null
  +estimateWpm(transcriptText: string, durationSec: number): number
  +verifyClipDifficulty(slice: SlicedTranscript, videoMeta: YouTubeCandidate): Promise<ListeningClip>
  +generateQuestions(clip: ListeningClip, targetCefr: CefrLevel): Promise<{ data: ListeningQuestion; fromCache: boolean }>
}

class AdaptiveEngineService {
  -embeddings: EmbeddingAdapter
  -youtube: YouTubePipelineService
  -grading: AIGradingService
  +recordMistakes(userId: string, skill: SkillType, mistakes: DetectedMistake[]): Promise<MistakePattern[]>
  +recordCleanAttempt(userId: string, skill: SkillType, drilledCodes: string[]): Promise<MistakePattern[]>
  +getWeaknessQueue(userId: string): Promise<MistakePattern[]>
  +buildDailySession(userId: string): Promise<DailySessionPlan>
  +getDueRetests(userId: string): Promise<SkillLevel[]>
  +runLevelUpRetest(userId: string, skill: SkillType, submission: RetestSubmission): Promise<LevelUpRetestOutcome>
}

UserProfile "1" --> "4" SkillLevel
UserProfile "1" --> "*" PracticeSession
PracticeSession "1" --> "*" SessionAttempt
UserProfile "1" --> "*" MistakePattern
UserProfile "1" --> "*" UserSeenItem
ListeningClip "1" --> "*" ListeningQuestion
SessionAttempt "*" --> "0..1" ListeningClip

AIGradingService --> LLMAdapter
AIGradingService --> TTSAdapter
YouTubePipelineService --> TranscriptProvider
YouTubePipelineService --> LLMAdapter
AdaptiveEngineService --> EmbeddingAdapter
AdaptiveEngineService --> YouTubePipelineService
AdaptiveEngineService --> AIGradingService
@enduml
```
