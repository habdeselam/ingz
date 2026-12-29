import type {
  ActiveChunk,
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
} from '../domain/types';

export const ALL_SKILLS: readonly SkillType[] = ['listening', 'speaking', 'thinking', 'writing'];

const STORAGE_KEY = 'cadence_mock_db_v1';

export interface MockDbSnapshot {
  profiles: Record<string, UserProfile>;
  skillLevels: SkillLevel[];
  practiceSessions: PracticeSession[];
  sessionAttempts: SessionAttempt[];
  mistakePatterns: MistakePattern[];
  activeChunks: ActiveChunk[];
  userSeenItems: UserSeenItem[];
  listeningClips: ListeningClip[];
  listeningQuestions: ListeningQuestion[];
  watchedVideoIds: Record<string, string[]>;
  ttsAudioCache: Record<string, TTSCacheEntry>;
  activeUserId: string | null;
}

function emptySnapshot(): MockDbSnapshot {
  return {
    profiles: {},
    skillLevels: [],
    practiceSessions: [],
    sessionAttempts: [],
    mistakePatterns: [],
    activeChunks: [],
    userSeenItems: [],
    listeningClips: [],
    listeningQuestions: [],
    watchedVideoIds: {},
    ttsAudioCache: {},
    activeUserId: null,
  };
}

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

class LocalMockDatabase {
  private state: MockDbSnapshot = this.load();

  private load(): MockDbSnapshot {
    if (!canUseLocalStorage()) {
      return emptySnapshot();
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptySnapshot();
      const parsed = JSON.parse(raw) as Partial<MockDbSnapshot>;
      return {
        ...emptySnapshot(),
        ...parsed,
      };
    } catch {
      return emptySnapshot();
    }
  }

  private persist(): void {
    if (!canUseLocalStorage()) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors in restricted private browsing modes.
    }
  }

  public getSnapshot(): MockDbSnapshot {
    return this.state;
  }

  public reset(): void {
    this.state = emptySnapshot();
    this.persist();
  }

  public ensureDemoUser(
    displayName = 'Learner',
    interests: string[] = ['technology', 'design', 'career', 'psychology'],
  ): { profile: UserProfile; skills: SkillLevel[] } {
    const userId = '00000000-0000-4000-8000-000000000001';
    const now = new Date().toISOString();

    let profile = this.state.profiles[userId];
    if (!profile) {
      profile = {
        id: userId,
        displayName,
        nativeLanguages: ['arabic', 'darja', 'french'],
        interests,
        preferredTheme: 'light',
        placementCompleted: false,
        dailyGoalMinutes: 15,
        createdAt: now,
        updatedAt: now,
      };
      this.state.profiles[userId] = profile;
    }

    const existing = this.state.skillLevels.filter((row) => row.userId === userId);
    if (existing.length < 4) {
      const defaults: Record<SkillType, { cefr: CefrLevel; score: number }> = {
        listening: { cefr: 'B2', score: 68 },
        speaking: { cefr: 'B1', score: 56 },
        thinking: { cefr: 'B1', score: 52 },
        writing: { cefr: 'B2', score: 71 },
      };
      for (const skill of ALL_SKILLS) {
        if (!existing.some((row) => row.skill === skill)) {
          this.state.skillLevels.push({
            id: `skill-${userId}-${skill}`,
            userId,
            skill,
            cefrLevel: defaults[skill].cefr,
            numericScore: defaults[skill].score,
            confidence: 0.5,
            sessionsSinceRetest: 0,
            retestThreshold: 12,
            consecutiveLowRetests: 0,
            trailingAvgScore: defaults[skill].score,
            lastGradedAt: null,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    this.state.activeUserId = userId;
    this.persist();
    return {
      profile,
      skills: this.getSkillLevels(userId),
    };
  }

  public getProfile(userId: string): UserProfile | null {
    return this.state.profiles[userId] ?? null;
  }

  public updateProfile(userId: string, patch: Partial<UserProfile>): UserProfile | null {
    const existing = this.state.profiles[userId];
    if (!existing) return null;
    const updated: UserProfile = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    this.state.profiles[userId] = updated;
    this.persist();
    return updated;
  }

  public setActiveUserId(userId: string | null): void {
    this.state.activeUserId = userId;
    this.persist();
  }

  public getActiveUserId(): string | null {
    return this.state.activeUserId;
  }

  public getSkillLevels(userId: string): SkillLevel[] {
    return ALL_SKILLS.map((skill) =>
      this.state.skillLevels.find((row) => row.userId === userId && row.skill === skill),
    ).filter((row): row is SkillLevel => Boolean(row));
  }

  /**
   * ACID-like synchronous commit updating all 4 skill levels atomically
   * and resetting sessionsSinceRetest = 0 after placement completion.
   */
  public commitPlacementAtomic(
    userId: string,
    sessionId: string,
    updates: Record<SkillType, { cefrLevel: CefrLevel; numericScore: number; confidence: number }>,
  ): SkillLevel[] {
    const now = new Date().toISOString();
    const snapshotCopy = structuredClone(this.state);
    try {
      for (const skill of ALL_SKILLS) {
        const entry = updates[skill];
        const idx = this.state.skillLevels.findIndex(
          (row) => row.userId === userId && row.skill === skill,
        );
        if (idx >= 0) {
          this.state.skillLevels[idx] = {
            ...this.state.skillLevels[idx],
            cefrLevel: entry.cefrLevel,
            numericScore: entry.numericScore,
            confidence: entry.confidence,
            sessionsSinceRetest: 0,
            lastGradedAt: now,
            updatedAt: now,
          };
        } else {
          this.state.skillLevels.push({
            id: `skill-${userId}-${skill}`,
            userId,
            skill,
            cefrLevel: entry.cefrLevel,
            numericScore: entry.numericScore,
            confidence: entry.confidence,
            sessionsSinceRetest: 0,
            retestThreshold: 12,
            lastGradedAt: now,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      if (this.state.profiles[userId]) {
        this.state.profiles[userId] = {
          ...this.state.profiles[userId],
          placementCompleted: true,
          updatedAt: now,
        };
      }

      const sIdx = this.state.practiceSessions.findIndex((s) => s.id === sessionId);
      if (sIdx >= 0) {
        this.state.practiceSessions[sIdx] = {
          ...this.state.practiceSessions[sIdx],
          status: 'completed',
          completedAt: now,
        };
      }

      this.persist();
      return this.getSkillLevels(userId);
    } catch (error) {
      this.state = snapshotCopy;
      throw error;
    }
  }

  public recordSkillSessionCompletion(
    userId: string,
    skill: SkillType,
    numericScore: number,
    assignedCefr?: CefrLevel,
  ): SkillLevel {
    const now = new Date().toISOString();
    const idx = this.state.skillLevels.findIndex(
      (row) => row.userId === userId && row.skill === skill,
    );
    if (idx < 0) {
      throw new Error(`Missing skill_level row for ${userId}/${skill}`);
    }
    const current = this.state.skillLevels[idx];
    const nextScore = Math.round((current.numericScore * 0.65 + numericScore * 0.35) * 100) / 100;
    const prevTrailing = current.trailingAvgScore ?? current.numericScore;
    const updated: SkillLevel = {
      ...current,
      numericScore: nextScore,
      trailingAvgScore: Math.round((prevTrailing * 0.65 + numericScore * 0.35) * 100) / 100,
      cefrLevel: assignedCefr ?? current.cefrLevel,
      sessionsSinceRetest: current.sessionsSinceRetest + 1,
      lastGradedAt: now,
      updatedAt: now,
    };
    this.state.skillLevels[idx] = updated;
    this.persist();
    return updated;
  }

  public applyLevelUpRetestAtomic(
    userId: string,
    skill: SkillType,
    newCefr: CefrLevel,
    numericScore: number,
    confidence: number,
  ): SkillLevel {
    const now = new Date().toISOString();
    const idx = this.state.skillLevels.findIndex(
      (row) => row.userId === userId && row.skill === skill,
    );
    if (idx < 0) {
      throw new Error(`Missing skill_level row for ${userId}/${skill}`);
    }
    const updated: SkillLevel = {
      ...this.state.skillLevels[idx],
      cefrLevel: newCefr,
      numericScore,
      confidence,
      sessionsSinceRetest: 0,
      lastGradedAt: now,
      updatedAt: now,
    };
    this.state.skillLevels[idx] = updated;
    this.persist();
    return updated;
  }

  public addSession(session: PracticeSession): PracticeSession {
    this.state.practiceSessions.push(session);
    this.persist();
    return session;
  }

  public addAttempt(attempt: SessionAttempt): SessionAttempt {
    this.state.sessionAttempts.push(attempt);
    this.persist();
    return attempt;
  }

  public getAttempts(userId: string): SessionAttempt[] {
    return this.state.sessionAttempts.filter((a) => a.userId === userId);
  }

  public getMistakePatterns(userId: string): MistakePattern[] {
    return this.state.mistakePatterns.filter((m) => m.userId === userId);
  }

  public updateSkillRetestTracking(
    userId: string,
    skill: SkillType,
    patch: { consecutiveLowRetests?: number; trailingAvgScore?: number | null },
  ): SkillLevel {
    const now = new Date().toISOString();
    const idx = this.state.skillLevels.findIndex(
      (row) => row.userId === userId && row.skill === skill,
    );
    if (idx < 0) {
      throw new Error(`Missing skill_level row for ${userId}/${skill}`);
    }
    const updated: SkillLevel = {
      ...this.state.skillLevels[idx],
      ...(patch.consecutiveLowRetests !== undefined
        ? { consecutiveLowRetests: patch.consecutiveLowRetests }
        : {}),
      ...(patch.trailingAvgScore !== undefined ? { trailingAvgScore: patch.trailingAvgScore } : {}),
      updatedAt: now,
    };
    this.state.skillLevels[idx] = updated;
    this.persist();
    return updated;
  }

  public getActiveChunks(userId: string): ActiveChunk[] {
    return this.state.activeChunks.filter((c) => c.userId === userId);
  }

  public upsertActiveChunk(chunk: ActiveChunk): ActiveChunk {
    const idx = this.state.activeChunks.findIndex(
      (c) =>
        c.userId === chunk.userId && c.chunkText.toLowerCase() === chunk.chunkText.toLowerCase(),
    );
    if (idx >= 0) {
      this.state.activeChunks[idx] = chunk;
    } else {
      this.state.activeChunks.push(chunk);
    }
    this.persist();
    return chunk;
  }

  public markChunkReused(userId: string, chunkId: string): ActiveChunk | null {
    const idx = this.state.activeChunks.findIndex((c) => c.userId === userId && c.id === chunkId);
    if (idx < 0) return null;
    const current = this.state.activeChunks[idx];
    const nextTimes = current.timesReused + 1;
    const updated: ActiveChunk = {
      ...current,
      timesReused: nextTimes,
      status: nextTimes >= 2 ? 'mastered' : 're_elicited',
      updatedAt: new Date().toISOString(),
    };
    this.state.activeChunks[idx] = updated;
    this.persist();
    return updated;
  }

  public upsertMistakePattern(pattern: MistakePattern): void {
    const idx = this.state.mistakePatterns.findIndex(
      (m) => m.userId === pattern.userId && m.patternCode === pattern.patternCode,
    );
    if (idx >= 0) {
      this.state.mistakePatterns[idx] = pattern;
    } else {
      this.state.mistakePatterns.push(pattern);
    }
    this.persist();
  }

  public getSeenItems(userId: string, skill?: SkillType): UserSeenItem[] {
    return this.state.userSeenItems.filter(
      (item) => item.userId === userId && (!skill || item.skill === skill),
    );
  }

  public addSeenItem(item: UserSeenItem): UserSeenItem {
    const exists = this.state.userSeenItems.some(
      (row) => row.userId === item.userId && row.itemKey === item.itemKey,
    );
    if (!exists) {
      this.state.userSeenItems.push(item);
      this.persist();
    }
    return item;
  }

  public getListeningClipByHash(contentHash: string): ListeningClip | null {
    return this.state.listeningClips.find((c) => c.contentHash === contentHash) ?? null;
  }

  public upsertListeningClip(clip: ListeningClip): ListeningClip {
    const idx = this.state.listeningClips.findIndex((c) => c.contentHash === clip.contentHash);
    if (idx >= 0) {
      this.state.listeningClips[idx] = clip;
    } else {
      this.state.listeningClips.push(clip);
    }
    this.persist();
    return clip;
  }

  public getListeningQuestionsByHash(cacheHash: string): ListeningQuestion | null {
    return this.state.listeningQuestions.find((q) => q.cacheHash === cacheHash) ?? null;
  }

  public saveListeningQuestions(entry: ListeningQuestion): ListeningQuestion {
    const idx = this.state.listeningQuestions.findIndex((q) => q.cacheHash === entry.cacheHash);
    if (idx >= 0) {
      this.state.listeningQuestions[idx] = entry;
    } else {
      this.state.listeningQuestions.push(entry);
    }
    this.persist();
    return entry;
  }

  public getWatchedVideoIds(userId: string): Set<string> {
    return new Set(this.state.watchedVideoIds[userId] ?? []);
  }

  public markVideoWatched(userId: string, youtubeVideoId: string): void {
    const existing = this.state.watchedVideoIds[userId] ?? [];
    if (!existing.includes(youtubeVideoId)) {
      this.state.watchedVideoIds[userId] = [...existing, youtubeVideoId];
      this.persist();
    }
  }

  public getTtsCache(cacheHash: string): TTSCacheEntry | null {
    return this.state.ttsAudioCache[cacheHash] ?? null;
  }

  public saveTtsCache(entry: TTSCacheEntry): TTSCacheEntry {
    this.state.ttsAudioCache[entry.cacheHash] = entry;
    this.persist();
    return entry;
  }
}

export const mockDb = new LocalMockDatabase();
