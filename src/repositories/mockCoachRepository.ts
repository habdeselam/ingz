import { getCuratedPlaylistsForCefr } from '../data/curatedEnglishPlaylists';
import { DEDICATED_ENGLISH_CHANNELS } from '../data/dedicatedEnglishChannels';
import { SEEDED_YOUTUBE_SOURCES } from '../data/seededYouTubeClips';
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
import { mockDb } from '../lib/mockDb';
import { cosineSimilarity } from '../services/adapters/embeddingAdapter';
import type { CoachRepository, PlacementLevelUpdate, RedundancyCheckResult } from './types';

export class MockCoachRepository implements CoachRepository {
  public readonly mode = 'mock' as const;

  public getActiveUserId(): string | null {
    return mockDb.getActiveUserId();
  }

  public setActiveUserId(userId: string | null): void {
    mockDb.setActiveUserId(userId);
  }

  public ensureDemoUser(
    displayName?: string,
    interests?: string[],
  ): { profile: UserProfile; skills: SkillLevel[] } {
    return mockDb.ensureDemoUser(displayName, interests);
  }

  public async getProfile(userId: string): Promise<UserProfile | null> {
    return mockDb.getProfile(userId);
  }

  public async updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    const updated = mockDb.updateProfile(userId, patch);
    if (!updated) {
      throw new Error(`Mock profile not found for ${userId}`);
    }
    return updated;
  }

  public async getSkillLevels(userId: string): Promise<SkillLevel[]> {
    return mockDb.getSkillLevels(userId);
  }

  public async commitPlacementAtomic(
    userId: string,
    sessionId: string,
    updates: Record<SkillType, PlacementLevelUpdate>,
  ): Promise<SkillLevel[]> {
    return mockDb.commitPlacementAtomic(userId, sessionId, updates);
  }

  public async recordSkillSessionCompletion(
    userId: string,
    skill: SkillType,
    numericScore: number,
    assignedCefr?: CefrLevel,
  ): Promise<SkillLevel> {
    return mockDb.recordSkillSessionCompletion(userId, skill, numericScore, assignedCefr);
  }

  public async applyLevelUpRetestAtomic(
    userId: string,
    skill: SkillType,
    newCefr: CefrLevel,
    numericScore: number,
    confidence: number,
  ): Promise<SkillLevel> {
    return mockDb.applyLevelUpRetestAtomic(userId, skill, newCefr, numericScore, confidence);
  }

  public async updateSkillRetestTracking(
    userId: string,
    skill: SkillType,
    patch: { consecutiveLowRetests?: number; trailingAvgScore?: number | null },
  ): Promise<SkillLevel> {
    return mockDb.updateSkillRetestTracking(userId, skill, patch);
  }

  public async getActiveChunks(userId: string): Promise<ActiveChunk[]> {
    return mockDb.getActiveChunks(userId);
  }

  public async upsertActiveChunk(chunk: ActiveChunk): Promise<ActiveChunk> {
    return mockDb.upsertActiveChunk(chunk);
  }

  public async markChunkReused(userId: string, chunkId: string): Promise<ActiveChunk | null> {
    return mockDb.markChunkReused(userId, chunkId);
  }

  public async addSession(session: PracticeSession): Promise<PracticeSession> {
    return mockDb.addSession(session);
  }

  public async addAttempt(attempt: SessionAttempt): Promise<SessionAttempt> {
    return mockDb.addAttempt(attempt);
  }

  public async getAttempts(userId: string): Promise<SessionAttempt[]> {
    return mockDb.getAttempts(userId);
  }

  public async getMistakePatterns(userId: string): Promise<MistakePattern[]> {
    return mockDb.getMistakePatterns(userId);
  }

  public async upsertMistakePattern(pattern: MistakePattern): Promise<MistakePattern> {
    mockDb.upsertMistakePattern(pattern);
    return pattern;
  }

  public async getActiveYouTubeChannels(): Promise<YouTubeChannel[]> {
    return DEDICATED_ENGLISH_CHANNELS.map((ch) => ({
      ...ch,
      topicTags: [...ch.topicTags],
    }));
  }

  public async getListeningPlaylistsByCefr(cefr: CefrLevel): Promise<YouTubePlaylist[]> {
    return getCuratedPlaylistsForCefr(cefr);
  }

  public async getSeenItems(userId: string, skill?: SkillType): Promise<UserSeenItem[]> {
    return mockDb.getSeenItems(userId, skill);
  }

  public async addSeenItem(item: UserSeenItem): Promise<UserSeenItem> {
    return mockDb.addSeenItem(item);
  }

  public async checkPromptRedundancy(
    userId: string,
    skill: SkillType,
    itemKey: string,
    embedding: number[],
    threshold = 0.85,
  ): Promise<RedundancyCheckResult> {
    const seen = mockDb.getSeenItems(userId, skill);
    if (seen.some((row) => row.itemKey === itemKey)) {
      return { isRedundant: true, maxSimilarity: 1, matchedItemKey: itemKey };
    }
    let maxSimilarity = 0;
    let matchedItemKey: string | null = null;
    for (const row of seen) {
      const sim = cosineSimilarity(embedding, row.embedding);
      if (sim > maxSimilarity) {
        maxSimilarity = sim;
        matchedItemKey = row.itemKey;
      }
      if (sim >= threshold) {
        return { isRedundant: true, maxSimilarity: sim, matchedItemKey: row.itemKey };
      }
    }
    return { isRedundant: false, maxSimilarity, matchedItemKey };
  }

  public async getUnseenListeningClips(
    userId: string,
    cefr: CefrLevel,
    topicTags: string[],
    limit = 5,
  ): Promise<ListeningClip[]> {
    const seenClipIds = new Set(
      mockDb
        .getSeenItems(userId, 'listening')
        .filter((i) => i.itemKind === 'clip' && i.clipId)
        .map((i) => i.clipId as string),
    );
    const watchedVideoIds = mockDb.getWatchedVideoIds(userId);
    const interestSet = new Set(topicTags.map((t) => t.toLowerCase()));
    return mockDb
      .getSnapshot()
      .listeningClips.filter(
        (clip) =>
          !seenClipIds.has(clip.id) &&
          !watchedVideoIds.has(clip.youtubeVideoId) &&
          clip.verifiedCefr === cefr,
      )
      .sort((a, b) => {
        const aHits = a.topicTags.filter((t) => interestSet.has(t.toLowerCase())).length;
        const bHits = b.topicTags.filter((t) => interestSet.has(t.toLowerCase())).length;
        return bHits - aHits;
      })
      .slice(0, limit);
  }

  public async getUnseenCatalogVideos(
    userId: string,
    cefr: CefrLevel,
    options?: {
      playlistUuid?: string | null;
      excludeVideoIds?: string[];
      limit?: number;
    },
  ): Promise<CatalogListeningVideo[]> {
    const watched = mockDb.getWatchedVideoIds(userId);
    const excluded = new Set(options?.excludeVideoIds ?? []);
    const maxItems = Math.max(1, options?.limit ?? 10);
    return SEEDED_YOUTUBE_SOURCES.filter(
      (src) =>
        src.cefrHint === cefr &&
        !watched.has(src.youtubeVideoId) &&
        !excluded.has(src.youtubeVideoId),
    )
      .slice(0, maxItems)
      .map((src) => ({
        id: `cat-${src.youtubeVideoId}`,
        playlistId: options?.playlistUuid ?? 'mock-playlist',
        playlistTitle: null,
        youtubeVideoId: src.youtubeVideoId,
        title: src.title,
        speakerLabel: src.speakerLabel,
        accentRegion: src.accentRegion,
        cefrLevel: src.cefrHint,
        sourceDurationSec: src.sourceDurationSec,
        publishedAt: src.publishedAt,
        topicTags: [...src.topicTags],
      }));
  }

  public async markListeningVideoWatched(userId: string, clip: ListeningClip): Promise<void> {
    mockDb.markVideoWatched(userId, clip.youtubeVideoId);
  }

  public async getListeningClipByHash(contentHash: string): Promise<ListeningClip | null> {
    return mockDb.getListeningClipByHash(contentHash);
  }

  public async upsertListeningClip(clip: ListeningClip): Promise<ListeningClip> {
    return mockDb.upsertListeningClip(clip);
  }

  public async getListeningQuestionsByHash(cacheHash: string): Promise<ListeningQuestion | null> {
    return mockDb.getListeningQuestionsByHash(cacheHash);
  }

  public async saveListeningQuestions(entry: ListeningQuestion): Promise<ListeningQuestion> {
    return mockDb.saveListeningQuestions(entry);
  }

  public async getTtsCache(cacheHash: string): Promise<TTSCacheEntry | null> {
    return mockDb.getTtsCache(cacheHash);
  }

  public async saveTtsCache(entry: TTSCacheEntry): Promise<TTSCacheEntry> {
    return mockDb.saveTtsCache(entry);
  }
}

export const defaultMockCoachRepository = new MockCoachRepository();
