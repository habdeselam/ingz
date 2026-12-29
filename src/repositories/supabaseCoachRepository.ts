import type { SupabaseClient } from '@supabase/supabase-js';
import { DEDICATED_ENGLISH_CHANNELS } from '../data/dedicatedEnglishChannels';
import type {
  ActiveChunk,
  CatalogListeningVideo,
  CefrLevel,
  ListeningClip,
  ListeningQuestion,
  MistakePattern,
  PracticeSession,
  ReductionWindow,
  SessionAttempt,
  SkillLevel,
  SkillType,
  TTSCacheEntry,
  UserProfile,
  UserSeenItem,
  YouTubeChannel,
  YouTubePlaylist,
} from '../domain/types';
import { isUuid } from '../lib/hash';
import { RepositoryError } from './errors';
import type { CoachRepository, PlacementLevelUpdate, RedundancyCheckResult } from './types';

function toPgVectorString(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

function parsePgVector(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => Number(v));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(/^\[/, '').replace(/\]$/, '');
    if (!trimmed) return [];
    return trimmed
      .split(',')
      .map((part) => Number(part.trim()))
      .filter((n) => Number.isFinite(n));
  }
  return [];
}

function mapProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: row.id as string,
    displayName: row.display_name as string,
    nativeLanguages: (row.native_languages as string[]) ?? ['arabic', 'darja', 'french'],
    interests: (row.interests as string[]) ?? [],
    preferredTheme: (row.preferred_theme as 'light' | 'dark') ?? 'light',
    placementCompleted: Boolean(row.placement_completed),
    dailyGoalMinutes: Number(row.daily_goal_minutes ?? 15),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapSkillLevel(row: Record<string, unknown>): SkillLevel {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    skill: row.skill as SkillType,
    cefrLevel: row.cefr_level as CefrLevel,
    numericScore: Number(row.numeric_score),
    confidence: Number(row.confidence),
    sessionsSinceRetest: Number(row.sessions_since_retest),
    retestThreshold: Number(row.retest_threshold),
    consecutiveLowRetests: Number(row.consecutive_low_retests ?? 0),
    trailingAvgScore:
      row.trailing_avg_score !== null && row.trailing_avg_score !== undefined
        ? Number(row.trailing_avg_score)
        : null,
    lastGradedAt: (row.last_graded_at as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapActiveChunk(row: Record<string, unknown>): ActiveChunk {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    chunkText: row.chunk_text as string,
    sourceSkill: row.source_skill as SkillType,
    sourceTone: (row.source_tone as ActiveChunk['sourceTone']) ?? null,
    contextNote: (row.context_note as string) ?? '',
    status: (row.status as ActiveChunk['status']) ?? 'queued',
    eligibleAfter: row.eligible_after as string,
    expiresAt: row.expires_at as string,
    timesReused: Number(row.times_reused ?? 0),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapMistakePattern(row: Record<string, unknown>): MistakePattern {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    skill: row.skill as SkillType,
    patternCode: row.pattern_code as string,
    category: row.category as string,
    label: row.label as string,
    l1Transfer: row.l1_transfer as MistakePattern['l1Transfer'],
    badExample: row.bad_example as string,
    goodExample: row.good_example as string,
    explanation: row.explanation as string,
    occurrences: Number(row.occurrences),
    cleanStreak: Number(row.clean_streak),
    masteryStatus: row.mastery_status as MistakePattern['masteryStatus'],
    lastSeenAt: row.last_seen_at as string,
    resolvedAt: (row.resolved_at as string | null) ?? null,
    nextProbeAt: (row.next_probe_at as string | null) ?? null,
    lastCleanAt: (row.last_clean_at as string | null) ?? null,
    halfLifeDays:
      row.half_life_days !== null && row.half_life_days !== undefined
        ? Number(row.half_life_days)
        : 1,
    probeStage: Number(row.probe_stage ?? 0),
    obligatoryAttempts: Number(row.obligatory_attempts ?? 0),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapListeningClip(row: Record<string, unknown>): ListeningClip {
  return {
    id: row.id as string,
    youtubeVideoId: row.youtube_video_id as string,
    title: row.title as string,
    speakerLabel: row.speaker_label as string,
    accentRegion: row.accent_region as string,
    startSec: Number(row.start_sec),
    endSec: Number(row.end_sec),
    durationSec: Number(row.duration_sec),
    sourceDurationSec:
      row.source_duration_sec !== null && row.source_duration_sec !== undefined
        ? Number(row.source_duration_sec)
        : null,
    publishedAt: (row.published_at as string | null) ?? null,
    playlistId: (row.playlist_id as string | null) ?? null,
    transcriptText: row.transcript_text as string,
    transcriptSegments: (row.transcript_segments as ListeningClip['transcriptSegments']) ?? [],
    transcriptSource: row.transcript_source as ListeningClip['transcriptSource'],
    wpm: Number(row.wpm),
    spm: row.spm !== null && row.spm !== undefined ? Number(row.spm) : null,
    lexicalCoverage:
      row.lexical_coverage !== null && row.lexical_coverage !== undefined
        ? Number(row.lexical_coverage)
        : null,
    speakerCount: Number(row.speaker_count ?? 1),
    reductionWindows: (row.reduction_windows as ReductionWindow[]) ?? [],
    slangDensityScore: Number(row.slang_density_score),
    idiomCount: Number(row.idiom_count),
    verifiedCefr: row.verified_cefr as CefrLevel,
    topicTags: (row.topic_tags as string[]) ?? [],
    contentHash: row.content_hash as string,
  };
}

function mapListeningQuestion(row: Record<string, unknown>): ListeningQuestion {
  return {
    id: row.id as string,
    clipId: row.clip_id as string,
    targetCefr: row.target_cefr as CefrLevel,
    cacheHash: row.cache_hash as string,
    questions: (row.questions_json as ListeningQuestion['questions']) ?? [],
    summaryPrompt: row.summary_prompt as string,
    modelUsed: row.model_used as string,
  };
}

/**
 * Fail-closed production Supabase repository.
 * Every query/RPC failure raises a typed RepositoryError — NEVER silently falls back to mockDb.
 */
export class SupabaseCoachRepository implements CoachRepository {
  public readonly mode = 'supabase' as const;
  private readonly client: SupabaseClient;
  private activeUserId: string | null = null;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  public getActiveUserId(): string | null {
    return this.activeUserId;
  }

  public setActiveUserId(userId: string | null): void {
    this.activeUserId = userId;
  }

  public ensureDemoUser(): { profile: UserProfile; skills: SkillLevel[] } {
    throw new RepositoryError(
      'ensureDemoUser',
      'Demo user provisioning is disabled in live Supabase mode.',
    );
  }

  public async getProfile(userId: string): Promise<UserProfile | null> {
    const { data, error } = await this.client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      throw new RepositoryError('getProfile', error.message, { cause: error });
    }
    return data ? mapProfile(data as Record<string, unknown>) : null;
  }

  public async updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    const payload: Record<string, unknown> = {};
    if (patch.displayName !== undefined) payload.display_name = patch.displayName;
    if (patch.interests !== undefined) payload.interests = patch.interests;
    if (patch.nativeLanguages !== undefined) payload.native_languages = patch.nativeLanguages;
    if (patch.preferredTheme !== undefined) payload.preferred_theme = patch.preferredTheme;
    if (patch.placementCompleted !== undefined) {
      payload.placement_completed = patch.placementCompleted;
    }
    if (patch.dailyGoalMinutes !== undefined) payload.daily_goal_minutes = patch.dailyGoalMinutes;

    const { data, error } = await this.client
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .single();
    if (error || !data) {
      throw new RepositoryError('updateProfile', error?.message ?? 'Profile update failed.', {
        cause: error,
      });
    }
    return mapProfile(data as Record<string, unknown>);
  }

  public async getSkillLevels(userId: string): Promise<SkillLevel[]> {
    const { data, error } = await this.client
      .from('skill_levels')
      .select('*')
      .eq('user_id', userId)
      .order('skill');
    if (error) {
      throw new RepositoryError('getSkillLevels', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map(mapSkillLevel);
  }

  public async commitPlacementAtomic(
    _userId: string,
    sessionId: string,
    updates: Record<SkillType, PlacementLevelUpdate>,
  ): Promise<SkillLevel[]> {
    const { data, error } = await this.client.rpc('commit_placement_results', {
      p_session_id: sessionId,
      p_levels: updates,
    });
    if (error) {
      throw new RepositoryError('commitPlacementAtomic', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map(mapSkillLevel);
  }

  public async recordSkillSessionCompletion(
    _userId: string,
    skill: SkillType,
    numericScore: number,
    assignedCefr?: CefrLevel,
  ): Promise<SkillLevel> {
    const { data, error } = await this.client.rpc('complete_daily_attempt_and_increment_counter', {
      p_skill: skill,
      p_score: numericScore,
      p_cefr: assignedCefr ?? null,
    });
    if (error || !data) {
      throw new RepositoryError(
        'recordSkillSessionCompletion',
        error?.message ?? 'Skill counter RPC returned no row.',
        { cause: error },
      );
    }
    return mapSkillLevel(data as Record<string, unknown>);
  }

  public async applyLevelUpRetestAtomic(
    _userId: string,
    skill: SkillType,
    newCefr: CefrLevel,
    numericScore: number,
    confidence: number,
  ): Promise<SkillLevel> {
    const { data, error } = await this.client.rpc('apply_level_up_retest_result', {
      p_skill: skill,
      p_new_cefr: newCefr,
      p_numeric_score: numericScore,
      p_confidence: confidence,
    });
    if (error || !data) {
      throw new RepositoryError(
        'applyLevelUpRetestAtomic',
        error?.message ?? 'Level-up RPC returned no row.',
        { cause: error },
      );
    }
    return mapSkillLevel(data as Record<string, unknown>);
  }

  public async updateSkillRetestTracking(
    userId: string,
    skill: SkillType,
    patch: { consecutiveLowRetests?: number; trailingAvgScore?: number | null },
  ): Promise<SkillLevel> {
    const payload: Record<string, unknown> = {};
    if (patch.consecutiveLowRetests !== undefined) {
      payload.consecutive_low_retests = patch.consecutiveLowRetests;
    }
    if (patch.trailingAvgScore !== undefined) {
      payload.trailing_avg_score = patch.trailingAvgScore;
    }
    const { data, error } = await this.client
      .from('skill_levels')
      .update(payload)
      .eq('user_id', userId)
      .eq('skill', skill)
      .select('*')
      .single();
    if (error || !data) {
      throw new RepositoryError(
        'updateSkillRetestTracking',
        error?.message ?? 'Retest tracking update failed.',
        { cause: error },
      );
    }
    return mapSkillLevel(data as Record<string, unknown>);
  }

  public async getActiveChunks(userId: string): Promise<ActiveChunk[]> {
    const { data, error } = await this.client
      .from('active_chunks')
      .select('*')
      .eq('user_id', userId)
      .order('eligible_after', { ascending: true });
    if (error) {
      throw new RepositoryError('getActiveChunks', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map(mapActiveChunk);
  }

  public async upsertActiveChunk(chunk: ActiveChunk): Promise<ActiveChunk> {
    const { data, error } = await this.client
      .from('active_chunks')
      .upsert(
        {
          user_id: chunk.userId,
          chunk_text: chunk.chunkText,
          source_skill: chunk.sourceSkill,
          source_tone: chunk.sourceTone,
          context_note: chunk.contextNote,
          status: chunk.status,
          eligible_after: chunk.eligibleAfter,
          expires_at: chunk.expiresAt,
          times_reused: chunk.timesReused,
        },
        { onConflict: 'user_id,chunk_text' },
      )
      .select('*')
      .single();
    if (error || !data) {
      throw new RepositoryError('upsertActiveChunk', error?.message ?? 'Chunk upsert failed.', {
        cause: error,
      });
    }
    return mapActiveChunk(data as Record<string, unknown>);
  }

  public async markChunkReused(userId: string, chunkId: string): Promise<ActiveChunk | null> {
    const { data: existing, error: fetchErr } = await this.client
      .from('active_chunks')
      .select('*')
      .eq('user_id', userId)
      .eq('id', chunkId)
      .maybeSingle();
    if (fetchErr) {
      throw new RepositoryError('markChunkReused', fetchErr.message, { cause: fetchErr });
    }
    if (!existing) return null;
    const nextTimes = Number((existing as Record<string, unknown>).times_reused ?? 0) + 1;
    const { data, error } = await this.client
      .from('active_chunks')
      .update({
        times_reused: nextTimes,
        status: nextTimes >= 2 ? 'mastered' : 're_elicited',
      })
      .eq('user_id', userId)
      .eq('id', chunkId)
      .select('*')
      .single();
    if (error || !data) {
      throw new RepositoryError('markChunkReused', error?.message ?? 'Chunk update failed.', {
        cause: error,
      });
    }
    return mapActiveChunk(data as Record<string, unknown>);
  }

  public async addSession(session: PracticeSession): Promise<PracticeSession> {
    const insertPayload: Record<string, unknown> = {
      user_id: session.userId,
      session_type: session.sessionType,
      status: session.status,
      target_skills: session.targetSkills,
      plan_json: session.planJson,
      started_at: session.startedAt,
      completed_at: session.completedAt,
    };
    if (isUuid(session.id)) {
      insertPayload.id = session.id;
    }

    const { data, error } = await this.client
      .from('practice_sessions')
      .insert(insertPayload)
      .select('id')
      .single();
    if (error || !data) {
      throw new RepositoryError('addSession', error?.message ?? 'Insert session failed.', {
        cause: error,
      });
    }
    return { ...session, id: data.id as string };
  }

  public async addAttempt(attempt: SessionAttempt): Promise<SessionAttempt> {
    const { data, error } = await this.client
      .from('session_attempts')
      .insert({
        session_id: attempt.sessionId,
        user_id: attempt.userId,
        skill: attempt.skill,
        clip_id: attempt.clipId,
        prompt_text: attempt.promptText,
        prompt_item_key: attempt.promptItemKey,
        user_response_text: attempt.userResponseText,
        audio_storage_path: attempt.audioStoragePath,
        transcript_text: attempt.transcriptText,
        filler_count: attempt.fillerCount,
        pause_events: attempt.pauseEvents,
        response_latency_ms: attempt.responseLatencyMs,
        duration_ms: attempt.durationMs,
        selected_tone: attempt.selectedTone,
        rubric_json: attempt.rubricJson,
        diff_json: attempt.diffJson,
        native_rewrite: attempt.nativeRewrite,
        assigned_cefr: attempt.assignedCefr,
        numeric_score: attempt.numericScore,
        model_used: attempt.modelUsed,
      })
      .select('id')
      .single();
    if (error || !data) {
      throw new RepositoryError('addAttempt', error?.message ?? 'Insert attempt failed.', {
        cause: error,
      });
    }
    return { ...attempt, id: data.id as string };
  }

  public async getAttempts(userId: string): Promise<SessionAttempt[]> {
    const { data, error } = await this.client
      .from('session_attempts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) {
      throw new RepositoryError('getAttempts', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: row.id as string,
      sessionId: row.session_id as string,
      userId: row.user_id as string,
      skill: row.skill as SkillType,
      clipId: (row.clip_id as string | null) ?? null,
      promptText: row.prompt_text as string,
      promptItemKey: row.prompt_item_key as string,
      userResponseText: (row.user_response_text as string | null) ?? null,
      audioStoragePath: (row.audio_storage_path as string | null) ?? null,
      transcriptText: (row.transcript_text as string | null) ?? null,
      fillerCount: Number(row.filler_count ?? 0),
      pauseEvents: (row.pause_events as SessionAttempt['pauseEvents']) ?? [],
      responseLatencyMs: (row.response_latency_ms as number | null) ?? null,
      durationMs: (row.duration_ms as number | null) ?? null,
      selectedTone: (row.selected_tone as SessionAttempt['selectedTone']) ?? null,
      rubricJson: row.rubric_json as SessionAttempt['rubricJson'],
      diffJson: (row.diff_json as SessionAttempt['diffJson']) ?? null,
      nativeRewrite: (row.native_rewrite as string | null) ?? null,
      assignedCefr: (row.assigned_cefr as CefrLevel | null) ?? null,
      numericScore: row.numeric_score !== null ? Number(row.numeric_score) : null,
      modelUsed: (row.model_used as string | null) ?? null,
      createdAt: row.created_at as string,
    }));
  }

  public async getMistakePatterns(userId: string): Promise<MistakePattern[]> {
    const { data, error } = await this.client
      .from('mistake_patterns')
      .select('*')
      .eq('user_id', userId);
    if (error) {
      throw new RepositoryError('getMistakePatterns', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map(mapMistakePattern);
  }

  public async upsertMistakePattern(pattern: MistakePattern): Promise<MistakePattern> {
    const { data, error } = await this.client
      .from('mistake_patterns')
      .upsert(
        {
          user_id: pattern.userId,
          skill: pattern.skill,
          pattern_code: pattern.patternCode,
          category: pattern.category,
          label: pattern.label,
          l1_transfer: pattern.l1Transfer,
          bad_example: pattern.badExample,
          good_example: pattern.goodExample,
          explanation: pattern.explanation,
          occurrences: pattern.occurrences,
          clean_streak: pattern.cleanStreak,
          mastery_status: pattern.masteryStatus,
          last_seen_at: pattern.lastSeenAt,
          resolved_at: pattern.resolvedAt,
          next_probe_at: pattern.nextProbeAt ?? null,
          last_clean_at: pattern.lastCleanAt ?? null,
          half_life_days: pattern.halfLifeDays ?? 1,
          probe_stage: pattern.probeStage ?? 0,
          obligatory_attempts: pattern.obligatoryAttempts ?? 0,
        },
        { onConflict: 'user_id,pattern_code' },
      )
      .select('*')
      .single();
    if (error || !data) {
      throw new RepositoryError('upsertMistakePattern', error?.message ?? 'Upsert failed.', {
        cause: error,
      });
    }
    return mapMistakePattern(data as Record<string, unknown>);
  }

  public async getActiveYouTubeChannels(): Promise<YouTubeChannel[]> {
    const { data, error } = await this.client
      .from('youtube_channels')
      .select('id, channel_id, title, topic_tags, accent_region, base_cefr_hint')
      .eq('is_active', true)
      .order('title');
    if (error) {
      throw new RepositoryError('getActiveYouTubeChannels', error.message, { cause: error });
    }
    const focusByChannelId = new Map(
      DEDICATED_ENGLISH_CHANNELS.map((ch) => [ch.channelId, ch.focusSummary]),
    );
    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const channelId = row.channel_id as string;
      return {
        id: row.id as string,
        channelId,
        title: row.title as string,
        topicTags: (row.topic_tags as string[]) ?? [],
        accentRegion: (row.accent_region as string) ?? 'international',
        baseCefrHint: (row.base_cefr_hint as CefrLevel) ?? 'B2',
        focusSummary: focusByChannelId.get(channelId),
      };
    });
  }

  public async getListeningPlaylistsByCefr(cefr: CefrLevel): Promise<YouTubePlaylist[]> {
    const { data, error } = await this.client
      .from('youtube_playlists')
      .select(
        'id, playlist_id, channel_id, title, channel_title, cefr_level, accent_region, topic_tags, focus_summary, video_count',
      )
      .eq('cefr_level', cefr)
      .eq('is_active', true)
      .order('video_count', { ascending: false });
    if (error) {
      throw new RepositoryError('getListeningPlaylistsByCefr', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: row.id as string,
      playlistId: row.playlist_id as string,
      channelId: (row.channel_id as string | null) ?? null,
      title: row.title as string,
      channelTitle: row.channel_title as string,
      cefrLevel: (row.cefr_level as CefrLevel) ?? cefr,
      accentRegion: (row.accent_region as string) ?? 'international',
      topicTags: (row.topic_tags as string[]) ?? [],
      focusSummary: (row.focus_summary as string) ?? '',
      videoCount: Number(row.video_count ?? 0),
    }));
  }

  public async getSeenItems(userId: string, skill?: SkillType): Promise<UserSeenItem[]> {
    let query = this.client.from('user_seen_items').select('*').eq('user_id', userId);
    if (skill) {
      query = query.eq('skill', skill);
    }
    const { data, error } = await query;
    if (error) {
      throw new RepositoryError('getSeenItems', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: row.id as string,
      userId: row.user_id as string,
      skill: row.skill as SkillType,
      itemKind: row.item_kind as UserSeenItem['itemKind'],
      itemKey: row.item_key as string,
      clipId: (row.clip_id as string | null) ?? null,
      topicSignature: row.topic_signature as string,
      embedding: parsePgVector(row.embedding),
      seenAt: row.seen_at as string,
    }));
  }

  public async addSeenItem(item: UserSeenItem): Promise<UserSeenItem> {
    const { data, error } = await this.client
      .from('user_seen_items')
      .insert({
        user_id: item.userId,
        skill: item.skill,
        item_kind: item.itemKind,
        item_key: item.itemKey,
        clip_id: item.clipId,
        topic_signature: item.topicSignature,
        embedding: toPgVectorString(item.embedding),
      })
      .select('id')
      .single();
    if (error || !data) {
      throw new RepositoryError('addSeenItem', error?.message ?? 'Insert seen item failed.', {
        cause: error,
      });
    }
    return { ...item, id: data.id as string };
  }

  public async checkPromptRedundancy(
    _userId: string,
    skill: SkillType,
    itemKey: string,
    embedding: number[],
    threshold = 0.85,
  ): Promise<RedundancyCheckResult> {
    const { data, error } = await this.client.rpc('check_prompt_redundancy', {
      p_skill: skill,
      p_item_key: itemKey,
      p_embedding: toPgVectorString(embedding),
      p_similarity_threshold: threshold,
    });
    if (error) {
      throw new RepositoryError('checkPromptRedundancy', error.message, { cause: error });
    }
    const row = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
    return {
      isRedundant: Boolean(row?.is_redundant),
      maxSimilarity: Number(row?.max_similarity ?? 0),
      matchedItemKey: (row?.matched_item_key as string | null) ?? null,
    };
  }

  public async getUnseenListeningClips(
    _userId: string,
    cefr: CefrLevel,
    topicTags: string[],
    limit = 5,
  ): Promise<ListeningClip[]> {
    const { data, error } = await this.client.rpc('get_unseen_listening_clips', {
      p_cefr: cefr,
      p_topic_tags: topicTags,
      p_limit: limit,
    });
    if (error) {
      throw new RepositoryError('getUnseenListeningClips', error.message, { cause: error });
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map(mapListeningClip);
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
    let catalogQuery = this.client
      .from('listening_video_catalog')
      .select(
        'id, playlist_id, youtube_video_id, title, channel_title, accent_region, cefr_level, duration_sec, published_at, topic_tags',
      )
      .eq('is_active', true)
      .eq('transcript_unavailable', false)
      .eq('cefr_level', cefr)
      .gte('duration_sec', 300)
      .lte('duration_sec', 2100)
      .gte('published_at', '2023-01-01T00:00:00Z');

    if (options?.playlistUuid) {
      catalogQuery = catalogQuery.eq('playlist_id', options.playlistUuid);
    }

    const [catalogRes, watchedRes] = await Promise.all([
      catalogQuery
        .order('last_served_at', { ascending: true, nullsFirst: true })
        .order('published_at', { ascending: false })
        .limit(40),
      this.client
        .from('user_watched_videos')
        .select('youtube_video_id')
        .eq('user_id', userId)
        .eq('is_watched', true)
        .limit(500),
    ]);

    if (catalogRes.error) {
      throw new RepositoryError('getUnseenCatalogVideos', catalogRes.error.message, {
        cause: catalogRes.error,
      });
    }
    if (watchedRes.error) {
      throw new RepositoryError('getUnseenCatalogVideos', watchedRes.error.message, {
        cause: watchedRes.error,
      });
    }

    const excluded = new Set(options?.excludeVideoIds ?? []);
    for (const row of (watchedRes.data ?? []) as Array<{ youtube_video_id: string }>) {
      excluded.add(row.youtube_video_id);
    }

    const maxItems = Math.max(1, options?.limit ?? 10);
    return ((catalogRes.data ?? []) as Array<Record<string, unknown>>)
      .filter((row) => !excluded.has(row.youtube_video_id as string))
      .slice(0, maxItems)
      .map((row) => ({
        id: row.id as string,
        playlistId: row.playlist_id as string,
        playlistTitle: null,
        youtubeVideoId: row.youtube_video_id as string,
        title: row.title as string,
        speakerLabel: (row.channel_title as string) ?? 'Speaker',
        accentRegion: (row.accent_region as string) ?? 'international',
        cefrLevel: (row.cefr_level as CefrLevel) ?? cefr,
        sourceDurationSec: Number(row.duration_sec),
        publishedAt: row.published_at as string,
        topicTags: (row.topic_tags as string[]) ?? ['listening'],
      }));
  }

  public async markListeningVideoWatched(userId: string, clip: ListeningClip): Promise<void> {
    const { error } = await this.client.from('user_watched_videos').upsert(
      {
        user_id: userId,
        youtube_video_id: clip.youtubeVideoId,
        cefr_level: clip.verifiedCefr,
        is_watched: true,
        watched_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,youtube_video_id' },
    );
    if (error) {
      throw new RepositoryError('markListeningVideoWatched', error.message, { cause: error });
    }
  }

  public async getListeningClipByHash(contentHash: string): Promise<ListeningClip | null> {
    const { data, error } = await this.client
      .from('listening_clips')
      .select('*')
      .eq('content_hash', contentHash)
      .maybeSingle();
    if (error) {
      throw new RepositoryError('getListeningClipByHash', error.message, { cause: error });
    }
    return data ? mapListeningClip(data as Record<string, unknown>) : null;
  }

  public async upsertListeningClip(clip: ListeningClip): Promise<ListeningClip> {
    throw new RepositoryError(
      'upsertListeningClip',
      `Direct client writes to listening_clips are forbidden by RLS (${clip.youtubeVideoId}); use youtube-pipeline Edge Function.`,
    );
  }

  public async getListeningQuestionsByHash(cacheHash: string): Promise<ListeningQuestion | null> {
    const { data, error } = await this.client
      .from('listening_questions')
      .select('*')
      .eq('cache_hash', cacheHash)
      .maybeSingle();
    if (error) {
      throw new RepositoryError('getListeningQuestionsByHash', error.message, { cause: error });
    }
    return data ? mapListeningQuestion(data as Record<string, unknown>) : null;
  }

  public async saveListeningQuestions(entry: ListeningQuestion): Promise<ListeningQuestion> {
    throw new RepositoryError(
      'saveListeningQuestions',
      `Direct client writes to listening_questions are forbidden by RLS (${entry.cacheHash}); use youtube-pipeline Edge Function.`,
    );
  }

  public async getTtsCache(cacheHash: string): Promise<TTSCacheEntry | null> {
    const { data, error } = await this.client
      .from('tts_audio_cache')
      .select('*')
      .eq('cache_hash', cacheHash)
      .maybeSingle();
    if (error) {
      throw new RepositoryError('getTtsCache', error.message, { cause: error });
    }
    if (!data) return null;
    const row = data as Record<string, unknown>;
    return {
      cacheHash: row.cache_hash as string,
      normalizedText: row.normalized_text as string,
      voiceId: row.voice_id as string,
      storagePath: row.storage_path as string,
      durationMs: Number(row.duration_ms ?? 0),
      createdAt: row.created_at as string,
    };
  }

  public async saveTtsCache(entry: TTSCacheEntry): Promise<TTSCacheEntry> {
    throw new RepositoryError(
      'saveTtsCache',
      `Direct client writes to tts_audio_cache are forbidden by RLS (${entry.cacheHash}); use tts-synthesize Edge Function.`,
    );
  }
}
