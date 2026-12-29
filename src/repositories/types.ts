import type {
  ActiveChunk,
  CatalogListeningVideo,
  CefrLevel,
  ListeningClip,
  ListeningQuestion,
  MistakePattern,
  PracticeSession,
  SessionAttempt,
  SkillLevel,
  SkillType,
  TTSCacheEntry,
  UserProfile,
  UserSeenItem,
  YouTubeChannel,
  YouTubePlaylist,
} from '../domain/types';

export interface PlacementLevelUpdate {
  cefrLevel: CefrLevel;
  numericScore: number;
  confidence: number;
}

export interface RedundancyCheckResult {
  isRedundant: boolean;
  maxSimilarity: number;
  matchedItemKey: string | null;
}

export interface CoachRepository {
  readonly mode: 'mock' | 'supabase';

  // Profile & session bootstrapping
  getActiveUserId(): string | null;
  setActiveUserId(userId: string | null): void;
  ensureDemoUser(
    displayName?: string,
    interests?: string[],
  ): { profile: UserProfile; skills: SkillLevel[] };
  getProfile(userId: string): Promise<UserProfile | null>;
  updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile>;

  // Skill levels & atomic RPCs
  getSkillLevels(userId: string): Promise<SkillLevel[]>;
  commitPlacementAtomic(
    userId: string,
    sessionId: string,
    updates: Record<SkillType, PlacementLevelUpdate>,
  ): Promise<SkillLevel[]>;
  recordSkillSessionCompletion(
    userId: string,
    skill: SkillType,
    numericScore: number,
    assignedCefr?: CefrLevel,
  ): Promise<SkillLevel>;
  applyLevelUpRetestAtomic(
    userId: string,
    skill: SkillType,
    newCefr: CefrLevel,
    numericScore: number,
    confidence: number,
  ): Promise<SkillLevel>;
  updateSkillRetestTracking(
    userId: string,
    skill: SkillType,
    patch: { consecutiveLowRetests?: number; trailingAvgScore?: number | null },
  ): Promise<SkillLevel>;

  // Sessions & attempts
  addSession(session: PracticeSession): Promise<PracticeSession>;
  addAttempt(attempt: SessionAttempt): Promise<SessionAttempt>;
  getAttempts(userId: string): Promise<SessionAttempt[]>;

  // Mistake Memory & Active Chunks (delayed 3-8 day reuse, zero flashcards)
  getMistakePatterns(userId: string): Promise<MistakePattern[]>;
  upsertMistakePattern(pattern: MistakePattern): Promise<MistakePattern>;
  getActiveChunks(userId: string): Promise<ActiveChunk[]>;
  upsertActiveChunk(chunk: ActiveChunk): Promise<ActiveChunk>;
  markChunkReused(userId: string, chunkId: string): Promise<ActiveChunk | null>;

  // Anti-redundancy & listening catalog/caches
  getActiveYouTubeChannels(): Promise<YouTubeChannel[]>;
  getListeningPlaylistsByCefr(cefr: CefrLevel): Promise<YouTubePlaylist[]>;
  getSeenItems(userId: string, skill?: SkillType): Promise<UserSeenItem[]>;
  addSeenItem(item: UserSeenItem): Promise<UserSeenItem>;
  checkPromptRedundancy(
    userId: string,
    skill: SkillType,
    itemKey: string,
    embedding: number[],
    threshold?: number,
  ): Promise<RedundancyCheckResult>;
  getUnseenListeningClips(
    userId: string,
    cefr: CefrLevel,
    topicTags: string[],
    limit?: number,
  ): Promise<ListeningClip[]>;
  getUnseenCatalogVideos(
    userId: string,
    cefr: CefrLevel,
    options?: {
      playlistUuid?: string | null;
      excludeVideoIds?: string[];
      limit?: number;
    },
  ): Promise<CatalogListeningVideo[]>;
  markListeningVideoWatched(userId: string, clip: ListeningClip): Promise<void>;
  getListeningClipByHash(contentHash: string): Promise<ListeningClip | null>;
  upsertListeningClip(clip: ListeningClip): Promise<ListeningClip>;
  getListeningQuestionsByHash(cacheHash: string): Promise<ListeningQuestion | null>;
  saveListeningQuestions(entry: ListeningQuestion): Promise<ListeningQuestion>;
  getTtsCache(cacheHash: string): Promise<TTSCacheEntry | null>;
  saveTtsCache(entry: TTSCacheEntry): Promise<TTSCacheEntry>;
}
