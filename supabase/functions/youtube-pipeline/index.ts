import { createServiceWriteClient } from '../_shared/admin.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import {
  buildChatCompletionsUrl,
  resolveFallbackModelName,
  resolveModelName,
  safeLlmErrorSummary,
} from '../_shared/models.ts';
import {
  buildSchemaPromptAppendix,
  ListeningQuestionsOutputSchema,
  stripJsonFences,
  YoutubePipelineRequestSchema,
} from '../_shared/schemas.ts';
import {
  buildFallbackListeningQuestions,
  buildFullVideoQuestionTranscript,
  buildTranscriptJobStatusRequest,
  buildTranscriptRequest,
  decodeHtmlEntities,
  filterEligibleYoutubeVideos,
  isWatchHtmlEmbeddable,
  MAX_SOURCE_DURATION_SEC,
  MIN_PUBLISHED_AT_ISO,
  MIN_SOURCE_DURATION_SEC,
  parseIso8601DurationSec,
  parseTranscriptSegments,
  parseYoutubeVideoStatusEmbeddable,
  PLAYLIST_SYNC_TTL_MS,
  selectCatalogCandidates,
  slice45to90,
  type CatalogVideoRow,
  type RawSegment,
  type SlicedEdgeTranscript,
} from '../_shared/transcript.ts';

interface CandidateMeta {
  videoId: string;
  title: string;
  channelUuid: string | null;
  playlistUuid: string | null;
  playlistTitle: string | null;
  sourceDurationSec: number | null;
  publishedAt: string | null;
  verifiedEmbeddableAt: string | null;
  catalogCefr: string | null;
  fromCatalog: boolean;
  speakerLabel: string;
  accentRegion: string;
  topicTags: string[];
}

interface ClipRow {
  id: string;
  channel_id: string | null;
  playlist_id?: string | null;
  youtube_video_id: string;
  title: string;
  speaker_label: string;
  accent_region: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  source_duration_sec?: number | null;
  published_at?: string | null;
  transcript_text: string;
  transcript_segments: RawSegment[] | null;
  transcript_source: 'third_party_api';
  wpm: number;
  spm: number | null;
  lexical_coverage: number | null;
  speaker_count: number | null;
  reduction_windows: ReturnType<typeof extractEdgeReductionWindows> | null;
  slang_density_score: number;
  idiom_count: number;
  verified_cefr: string;
  topic_tags: string[] | null;
  content_hash: string;
}

interface PlaylistMetaRow {
  id: string;
  playlist_id: string;
  channel_id: string | null;
  title: string;
  channel_title: string;
  cefr_level: string;
  accent_region: string;
  topic_tags: string[] | null;
  last_fetched_at: string | null;
}

interface QuestionRow {
  id: string;
  clip_id: string;
  target_cefr: string;
  cache_hash: string;
  questions_json: unknown;
  summary_prompt: string;
  model_used: string;
}

const TRANSIENT_LLM_STATUSES = new Set([429, 500, 502, 503, 504]);
const LLM_FETCH_TIMEOUT_MS = 12_000;
const TRANSCRIPT_FETCH_TIMEOUT_MS = 10_000;
const EMBED_CHECK_TIMEOUT_MS = 6_000;
const YOUTUBE_API_TIMEOUT_MS = 8_000;
const SUPADATA_MIN_INTERVAL_MS = 1100;
const MAX_LIVE_TRANSCRIPT_ATTEMPTS = 4;
const ASYNC_JOB_MAX_POLLS = 3;
const ASYNC_JOB_POLL_INTERVAL_MS = 1200;
const AUTO_SYNC_MAX_PLAYLISTS = 2;

const MIN_PUBLISHED_AT_MS = Date.parse(MIN_PUBLISHED_AT_ISO);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function scheduleBackground(promise: Promise<unknown>): void {
  const safePromise = promise.catch((err) => {
    console.error('youtube-pipeline:bg_task_failed', err instanceof Error ? err.message : 'error');
  });
  const runtime = (
    globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }
  ).EdgeRuntime;
  if (typeof runtime?.waitUntil === 'function') {
    runtime.waitUntil(safePromise);
  }
}

function isFreshTimestamp(iso: string | null | undefined, ttlMs: number): boolean {
  if (!iso) return false;
  const parsedMs = Date.parse(iso);
  if (!Number.isFinite(parsedMs)) return false;
  return Date.now() - parsedMs < ttlMs;
}

function parseRetryAfterMs(headerValue: string | null): number {
  if (!headerValue) return 1500;
  const seconds = Number(headerValue.trim());
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.max(1200, Math.min(2500, Math.round(seconds * 1000)));
  }
  return 1500;
}

async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim().toLowerCase().replace(/\s+/g, ' ');
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function countApproxSyllables(text: string): number {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  let total = 0;
  for (const w of words) {
    const clean = w.replace(/[^a-z]/g, '');
    if (!clean) continue;
    if (clean.length <= 3) {
      total += 1;
      continue;
    }
    const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    total += Math.max(1, (trimmed.match(/[aeiouy]{1,2}/g) ?? []).length);
  }
  return total;
}

function estimateLexicalCoverageEdge(text: string): number {
  const words = text
    .toLowerCase()
    .replace(/[^a-z'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 0.95;
  const shortRatio = words.filter((w) => w.length <= 5).length / words.length;
  return Math.max(0.7, Math.min(0.99, Math.round((0.76 + shortRatio * 0.22) * 1000) / 1000));
}

function extractEdgeReductionWindows(segments: RawSegment[], clipStartSec: number) {
  const patterns: Array<{ regex: RegExp; written: string; hint: string; process: string }> = [
    {
      regex: /\ba lot of\b/i,
      written: 'a lot of',
      hint: 'uh-lo-ɾuv',
      process: 'Flapping + Weak Form',
    },
    {
      regex: /\bgoing to\b/i,
      written: 'going to',
      hint: 'gonna /gənə/',
      process: 'Reduction / Elision',
    },
    {
      regex: /\bgot to\b/i,
      written: 'got to',
      hint: 'go-ɾa /gɑːɾə/',
      process: 'Flapping / Reduction',
    },
    { regex: /\bwould you\b/i, written: 'would you', hint: '/wʊdʒʊ/', process: 'Coalescence' },
    { regex: /\bkind of\b/i, written: 'kind of', hint: 'kinda /kaɪndə/', process: 'Weak Form' },
    {
      regex: /\bwant to\b/i,
      written: 'want to',
      hint: 'wanna /wɒnə/',
      process: 'Elision / Assimilation',
    },
  ];
  const out = [];
  for (const seg of segments) {
    if (out.length >= 2) break;
    const match = patterns.find((p) => p.regex.test(seg.text));
    if (!match) continue;
    const startSec = Math.max(clipStartSec, Math.floor(seg.startSec));
    const endSec = Math.min(
      startSec + 8,
      Math.max(startSec + 4, Math.ceil(seg.startSec + seg.durationSec)),
    );
    out.push({
      startSec,
      endSec,
      writtenForm: match.written,
      reducedHint: match.hint,
      processLabel: match.process,
      transcriptSnippet: seg.text.trim(),
    });
  }
  return out;
}

async function syncPlaylistsFromYouTubeApi(
  admin: ReturnType<typeof createServiceWriteClient>,
  playlists: PlaylistMetaRow[],
  youtubeApiKey: string,
  options?: { maxPagesPerPlaylist?: number },
): Promise<{ syncedPlaylists: number; upsertedVideos: number; skippedVideos: number }> {
  const maxPages = Math.max(1, Math.min(2, options?.maxPagesPerPlaylist ?? 1));
  let syncedPlaylists = 0;
  let upsertedVideos = 0;
  let skippedVideos = 0;

  for (const pl of playlists) {
    const collectedIds: string[] = [];
    const positionById = new Map<string, number>();
    let pageToken: string | undefined;
    let stopEarly = false;

    for (let page = 0; page < maxPages; page += 1) {
      const params = new URLSearchParams({
        part: 'snippet,contentDetails',
        playlistId: pl.playlist_id,
        maxResults: '50',
        key: youtubeApiKey,
      });
      if (pageToken) {
        params.set('pageToken', pageToken);
      }

      let plRes: Response;
      try {
        plRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`,
          { signal: AbortSignal.timeout(YOUTUBE_API_TIMEOUT_MS) },
        );
      } catch {
        console.error('youtube-pipeline:playlist_items_timeout', pl.playlist_id);
        break;
      }

      if (!plRes.ok) {
        console.error('youtube-pipeline:playlist_items_failed', plRes.status, pl.playlist_id);
        break;
      }

      const plJson = (await plRes.json().catch(() => null)) as {
        nextPageToken?: unknown;
        items?: Array<{
          snippet?: {
            position?: unknown;
            publishedAt?: unknown;
          };
          contentDetails?: {
            videoId?: unknown;
            videoPublishedAt?: unknown;
          };
        }>;
      } | null;

      const items = plJson?.items ?? [];
      if (items.length === 0) break;

      let olderCount = 0;
      for (const item of items) {
        const videoId =
          typeof item.contentDetails?.videoId === 'string' ? item.contentDetails.videoId : '';
        if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;

        const pubRaw =
          typeof item.contentDetails?.videoPublishedAt === 'string'
            ? item.contentDetails.videoPublishedAt
            : typeof item.snippet?.publishedAt === 'string'
              ? item.snippet.publishedAt
              : '';
        const pubMs = pubRaw ? Date.parse(pubRaw) : Number.NaN;
        if (Number.isFinite(pubMs) && pubMs < MIN_PUBLISHED_AT_MS) {
          olderCount += 1;
          continue;
        }

        if (!positionById.has(videoId)) {
          const pos =
            typeof item.snippet?.position === 'number' && Number.isFinite(item.snippet.position)
              ? Math.max(0, Math.floor(item.snippet.position))
              : collectedIds.length;
          positionById.set(videoId, pos);
          collectedIds.push(videoId);
        }
      }

      if (olderCount === items.length) {
        stopEarly = true;
      }
      pageToken =
        !stopEarly && typeof plJson?.nextPageToken === 'string' && plJson.nextPageToken.length > 0
          ? plJson.nextPageToken
          : undefined;
      if (!pageToken) break;
    }

    const nowIso = new Date().toISOString();
    let playlistUpserted = 0;

    for (let i = 0; i < collectedIds.length; i += 50) {
      const batch = collectedIds.slice(i, i + 50);
      const vidParams = new URLSearchParams({
        part: 'snippet,contentDetails,status',
        id: batch.join(','),
        key: youtubeApiKey,
      });

      let vidRes: Response;
      try {
        vidRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${vidParams.toString()}`, {
          signal: AbortSignal.timeout(YOUTUBE_API_TIMEOUT_MS),
        });
      } catch {
        console.error('youtube-pipeline:videos_list_timeout', pl.playlist_id);
        continue;
      }

      if (!vidRes.ok) {
        console.error('youtube-pipeline:videos_list_failed', vidRes.status, pl.playlist_id);
        continue;
      }

      const vidJson = (await vidRes.json().catch(() => null)) as unknown;
      const eligible = filterEligibleYoutubeVideos(vidJson, {
        minDurationSec: MIN_SOURCE_DURATION_SEC,
        maxDurationSec: MAX_SOURCE_DURATION_SEC,
        minPublishedAtIso: MIN_PUBLISHED_AT_ISO,
      });

      skippedVideos += Math.max(0, batch.length - eligible.length);
      if (eligible.length === 0) continue;

      const upsertRows = eligible.map((v) => ({
        playlist_id: pl.id,
        channel_id: pl.channel_id,
        youtube_video_id: v.videoId,
        title: v.title,
        channel_title: pl.channel_title || v.channelTitle,
        accent_region: pl.accent_region || 'international',
        cefr_level: pl.cefr_level,
        duration_sec: v.durationSec,
        published_at: v.publishedAt,
        verified_embeddable_at: nowIso,
        playlist_position: positionById.get(v.videoId) ?? 0,
        topic_tags: pl.topic_tags && pl.topic_tags.length > 0 ? pl.topic_tags : ['listening'],
        is_active: true,
      }));

      const { error: upErr } = await admin
        .from('listening_video_catalog')
        .upsert(upsertRows, { onConflict: 'youtube_video_id', ignoreDuplicates: true });
      if (upErr) {
        console.error('youtube-pipeline:catalog_sync_upsert_failed', upErr.code ?? 'db_error');
      } else {
        playlistUpserted += upsertRows.length;
      }
    }

    const { count: activeCount } = await admin
      .from('listening_video_catalog')
      .select('id', { count: 'exact', head: true })
      .eq('playlist_id', pl.id)
      .eq('is_active', true);

    const { error: plTouchErr } = await admin
      .from('youtube_playlists')
      .update({
        last_fetched_at: nowIso,
        video_count: activeCount ?? 0,
      })
      .eq('id', pl.id);
    if (plTouchErr) {
      console.error('youtube-pipeline:playlist_sync_touch_failed', plTouchErr.code ?? 'db_error');
    }

    syncedPlaylists += 1;
    upsertedVideos += playlistUpserted;
  }

  return { syncedPlaylists, upsertedVideos, skippedVideos };
}

async function filterEmbeddableVideoIds(
  videoIds: string[],
  youtubeApiKey: string | undefined,
): Promise<{ embeddableIds: Set<string>; blockedIds: string[] }> {
  const uniqueIds = Array.from(new Set(videoIds)).slice(0, 50);
  if (uniqueIds.length === 0) {
    return { embeddableIds: new Set(), blockedIds: [] };
  }

  if (youtubeApiKey) {
    try {
      const statusUrl = `https://www.googleapis.com/youtube/v3/videos?part=status&id=${encodeURIComponent(uniqueIds.join(','))}&key=${encodeURIComponent(youtubeApiKey)}`;
      const statusRes = await fetch(statusUrl, {
        signal: AbortSignal.timeout(EMBED_CHECK_TIMEOUT_MS),
      });
      if (statusRes.ok) {
        const statusJson = (await statusRes.json().catch(() => null)) as unknown;
        return parseYoutubeVideoStatusEmbeddable(uniqueIds, statusJson);
      }
      console.error('youtube-pipeline:embed_status_api_failed', statusRes.status);
    } catch {
      console.error('youtube-pipeline:embed_status_api_timeout');
    }
  }

  const embeddableIds = new Set<string>();
  const blockedIds: string[] = [];
  const sampleToProbe = uniqueIds.slice(0, 6);
  const probeSet = new Set(sampleToProbe);

  await Promise.all(
    sampleToProbe.map(async (vid) => {
      try {
        const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; ingzCoach/1.0)',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          signal: AbortSignal.timeout(EMBED_CHECK_TIMEOUT_MS),
        });
        if (!res.ok) {
          embeddableIds.add(vid);
          return;
        }
        const html = await res.text();
        const check = isWatchHtmlEmbeddable(html);
        if (check === false) {
          blockedIds.push(vid);
        } else {
          embeddableIds.add(vid);
        }
      } catch {
        embeddableIds.add(vid);
      }
    }),
  );

  for (const vid of uniqueIds) {
    if (!probeSet.has(vid)) {
      embeddableIds.add(vid);
    }
  }

  return { embeddableIds, blockedIds };
}

async function deactivateBlockedVideos(
  admin: ReturnType<typeof createServiceWriteClient>,
  blockedIds: string[],
): Promise<void> {
  if (blockedIds.length === 0) return;
  const { error: catErr } = await admin
    .from('listening_video_catalog')
    .update({ is_active: false })
    .in('youtube_video_id', blockedIds);
  if (catErr) {
    console.error('youtube-pipeline:deactivate_catalog_failed', catErr.code ?? 'db_error');
  }
  const { error: clipErr } = await admin
    .from('listening_clips')
    .delete()
    .in('youtube_video_id', blockedIds);
  if (clipErr) {
    console.error('youtube-pipeline:purge_clips_failed', clipErr.code ?? 'db_error');
  }
}

function serializeClip(
  clipRow: ClipRow,
  fallbackSegments: RawSegment[],
  fallbackTopics: string[],
  fallbackSpm: number,
  fallbackCoverage: number,
  fallbackWindows: ReturnType<typeof extractEdgeReductionWindows>,
  playlistTitle: string | null = null,
) {
  return {
    id: clipRow.id,
    youtubeVideoId: clipRow.youtube_video_id,
    title: clipRow.title,
    speakerLabel: clipRow.speaker_label,
    accentRegion: clipRow.accent_region,
    startSec: Number(clipRow.start_sec),
    endSec: Number(clipRow.end_sec),
    durationSec: Number(clipRow.duration_sec),
    sourceDurationSec:
      clipRow.source_duration_sec !== null && clipRow.source_duration_sec !== undefined
        ? Number(clipRow.source_duration_sec)
        : null,
    publishedAt: clipRow.published_at ?? null,
    playlistId: clipRow.playlist_id ?? null,
    playlistTitle,
    transcriptText: clipRow.transcript_text,
    transcriptSegments: clipRow.transcript_segments ?? fallbackSegments,
    transcriptSource: clipRow.transcript_source,
    wpm: Number(clipRow.wpm),
    spm: clipRow.spm !== null && clipRow.spm !== undefined ? Number(clipRow.spm) : fallbackSpm,
    lexicalCoverage:
      clipRow.lexical_coverage !== null && clipRow.lexical_coverage !== undefined
        ? Number(clipRow.lexical_coverage)
        : fallbackCoverage,
    speakerCount: Number(clipRow.speaker_count ?? 1),
    reductionWindows: clipRow.reduction_windows ?? fallbackWindows,
    slangDensityScore: Number(clipRow.slang_density_score),
    idiomCount: Number(clipRow.idiom_count),
    verifiedCefr: clipRow.verified_cefr,
    topicTags: clipRow.topic_tags ?? fallbackTopics,
    contentHash: clipRow.content_hash,
  };
}

function buildCachedResponse(
  clipRow: ClipRow,
  qRow: QuestionRow,
  playlistTitle: string | null = null,
) {
  const segments = clipRow.transcript_segments ?? [];
  const clip = serializeClip(
    clipRow,
    segments,
    clipRow.topic_tags ?? ['general'],
    Number(clipRow.spm ?? 180),
    Number(clipRow.lexical_coverage ?? 0.9),
    clipRow.reduction_windows ?? [],
    playlistTitle,
  );
  const questionSet = {
    id: qRow.id,
    clipId: qRow.clip_id,
    targetCefr: qRow.target_cefr,
    cacheHash: qRow.cache_hash,
    questions: qRow.questions_json,
    summaryPrompt: qRow.summary_prompt,
    modelUsed: qRow.model_used,
  };
  return {
    clip,
    questionSet,
    videoId: clip.youtubeVideoId,
    title: clip.title,
    startSec: clip.startSec,
    endSec: clip.endSec,
    durationSec: clip.durationSec,
    wpm: clip.wpm,
    transcriptText: clip.transcriptText,
    segments: clip.transcriptSegments,
    difficultyVerification: {
      wpm: clip.wpm,
      slangDensityScore: clip.slangDensityScore,
      idiomCount: clip.idiomCount,
      idiomsFound: [],
      verifiedCefr: clip.verifiedCefr,
      rationale: 'Reused verified listening clip from cache.',
    },
    questions: questionSet.questions,
    summaryPrompt: questionSet.summaryPrompt,
    modelUsed: questionSet.modelUsed,
  };
}

async function generateVerifiedQuestions(params: {
  videoId: string;
  title: string;
  wpm: number;
  durationSec: number;
  sourceDurationSec: number | null;
  transcriptText: string;
  llmSecret: string;
  targetCefr: string;
  catalogCefr?: string | null;
}): Promise<{
  validated: ReturnType<typeof ListeningQuestionsOutputSchema.parse>;
  modelUsed: string;
}> {
  const chatUrl = buildChatCompletionsUrl();
  let activeModel = resolveModelName('FAST_MODEL');
  let usedFallbackModel = false;
  let saw404 = false;
  let sawNon404Failure = false;
  let last404HostPath = '';
  let last404Model = activeModel;

  const baseSystemPrompt = [
    'You are an English listening examiner creating comprehension questions strictly grounded in the provided video transcript.',
    'Assess BOTH WPM and slang/idiom density to assign verifiedCefr (A1-C2).',
    `Generate 3 to 4 video-specific implicit-meaning questions calibrated to ${params.targetCefr} that directly reference concrete facts, arguments, examples, or speaker attitude from THIS transcript (never generic filler questions that could apply to any video).`,
    'Write a specific summaryPrompt asking the learner to summarize the core claim or example from this video.',
    buildSchemaPromptAppendix('listening_questions'),
  ].join('\n\n');

  let schemaAttempt = 0;
  let transientRetries = 0;
  while (schemaAttempt < 2) {
    let llmRes: Response;
    try {
      llmRes = await fetch(chatUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.llmSecret}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(LLM_FETCH_TIMEOUT_MS),
        body: JSON.stringify({
          model: activeModel,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                schemaAttempt === 0
                  ? baseSystemPrompt
                  : `${baseSystemPrompt} Previous output failed JSON schema validation. Emit strict valid JSON only.`,
            },
            {
              role: 'user',
              content: JSON.stringify({
                videoId: params.videoId,
                title: params.title,
                targetCefr: params.targetCefr,
                wpm: params.wpm,
                sliceDurationSec: params.durationSec,
                sourceDurationSec: params.sourceDurationSec,
                transcriptText: params.transcriptText,
              }),
            },
          ],
        }),
      });
    } catch (err) {
      sawNon404Failure = true;
      const errMsg = err instanceof Error ? err.message : 'timeout_or_network_error';
      const summary = safeLlmErrorSummary(504, errMsg, chatUrl, activeModel);
      console.error(
        'youtube-pipeline:llm_failed',
        504,
        activeModel,
        summary.hostPath,
        summary.snippet,
      );
      if (!usedFallbackModel) {
        const fallbackModel = resolveFallbackModelName(activeModel, 'FAST_MODEL');
        if (fallbackModel) {
          activeModel = fallbackModel;
          usedFallbackModel = true;
          continue;
        }
        if (transientRetries < 1) {
          transientRetries += 1;
          await sleep(1200);
          continue;
        }
      }
      break;
    }

    if (!llmRes.ok) {
      const errText = await llmRes.text().catch(() => '');
      const summary = safeLlmErrorSummary(llmRes.status, errText, chatUrl, activeModel);
      console.error(
        'youtube-pipeline:llm_failed',
        llmRes.status,
        activeModel,
        summary.hostPath,
        summary.snippet,
      );

      if (llmRes.status === 404) {
        saw404 = true;
        last404HostPath = summary.hostPath;
        last404Model = activeModel;
      } else {
        sawNon404Failure = true;
      }

      const isTransient = TRANSIENT_LLM_STATUSES.has(llmRes.status);
      if ((llmRes.status === 404 || isTransient) && !usedFallbackModel) {
        const fallbackModel = resolveFallbackModelName(activeModel, 'FAST_MODEL');
        if (fallbackModel) {
          activeModel = fallbackModel;
          usedFallbackModel = true;
          continue;
        }
        if (isTransient && transientRetries < 1) {
          transientRetries += 1;
          await sleep(1200);
          continue;
        }
      }

      if (saw404 && !sawNon404Failure) {
        throw new HttpError(
          502,
          'upstream_llm_error',
          `Clip verification LLM returned 404 for model "${last404Model}" at ${last404HostPath}. Check LLM_BASE_URL and LLM_FAST_MODEL in Supabase Secrets.`,
        );
      }
      break;
    }

    const llmJson = (await llmRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = llmJson.choices?.[0]?.message?.content ?? '';
    let parsedOutput: unknown;
    try {
      parsedOutput = JSON.parse(stripJsonFences(rawContent));
    } catch {
      console.error('youtube-pipeline:llm_json_parse_failed', schemaAttempt);
      schemaAttempt += 1;
      continue;
    }

    if (parsedOutput && typeof parsedOutput === 'object') {
      const obj = parsedOutput as { difficultyVerification?: Record<string, unknown> };
      if (obj.difficultyVerification && typeof obj.difficultyVerification === 'object') {
        const dv = obj.difficultyVerification;
        dv.wpm = params.wpm;
        dv.idiomCount = Math.max(0, Math.round(Number(dv.idiomCount ?? 0)));
        if (typeof dv.slangDensityScore === 'number' && Number.isFinite(dv.slangDensityScore)) {
          const normalized =
            dv.slangDensityScore > 1 && dv.slangDensityScore <= 100
              ? dv.slangDensityScore / 100
              : dv.slangDensityScore;
          dv.slangDensityScore = Math.max(0, Math.min(1, normalized));
        }
        if (!Array.isArray(dv.idiomsFound)) {
          dv.idiomsFound = [];
        }
      }
    }

    const check = ListeningQuestionsOutputSchema.safeParse(parsedOutput);
    if (check.success) {
      return { validated: check.data, modelUsed: activeModel };
    }
    console.error(
      'youtube-pipeline:llm_schema_failed',
      check.error.issues.map((i) => i.path.join('.')).join(','),
    );
    schemaAttempt += 1;
  }

  console.warn('youtube-pipeline:llm_fallback_deterministic', params.videoId, activeModel);
  const fallbackData = ListeningQuestionsOutputSchema.parse(
    buildFallbackListeningQuestions({
      title: params.title,
      wpm: params.wpm,
      durationSec: params.durationSec,
      transcriptText: params.transcriptText,
      targetCefr: params.targetCefr,
      catalogCefr: params.catalogCefr,
    }),
  );
  return { validated: fallbackData, modelUsed: 'deterministic-fallback' };
}

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    const { user, supabase } = await requireAuthenticatedUser(req);

    const rawBody = await readJsonWithLimit(req, 32_000);
    const parsed = YoutubePipelineRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HttpError(400, 'invalid_request', 'YouTube pipeline request failed validation.');
    }

    const transcriptApiUrl = Deno.env.get('TRANSCRIPT_API_URL');
    const transcriptApiKey = Deno.env.get('TRANSCRIPT_API_KEY');
    const youtubeApiKey = Deno.env.get('YOUTUBE_API_KEY');
    const llmApiKey = Deno.env.get('LLM_API_KEY');

    const admin = createServiceWriteClient();

    // Weekly playlist sync action (uses 1-unit playlistItems.list + videos.list ONLY)
    if (parsed.data.action === 'sync_playlists') {
      if (!youtubeApiKey) {
        throw new HttpError(503, 'service_unavailable', 'YOUTUBE_API_KEY is not configured.');
      }
      let syncQuery = admin
        .from('youtube_playlists')
        .select(
          'id, playlist_id, channel_id, title, channel_title, cefr_level, accent_region, topic_tags, last_fetched_at',
        )
        .eq('is_active', true);

      if (parsed.data.target_cefr) {
        syncQuery = syncQuery.eq('cefr_level', parsed.data.target_cefr);
      }
      if (parsed.data.playlist_ids && parsed.data.playlist_ids.length > 0) {
        syncQuery = syncQuery.in('playlist_id', parsed.data.playlist_ids);
      }

      const { data: syncRows, error: syncErr } = await syncQuery;
      if (syncErr) {
        console.error('youtube-pipeline:sync_query_failed', syncErr.code ?? 'db_error');
        throw new HttpError(502, 'storage_read_failed', 'Failed to load curated playlists.');
      }

      const allPlaylists = (syncRows ?? []) as PlaylistMetaRow[];
      const adminToken = (Deno.env.get('SYNC_ADMIN_TOKEN') ?? '').trim();
      const providedToken = (req.headers.get('x-sync-admin-token') ?? '').trim();
      const hasAdminToken =
        adminToken.length >= 16 &&
        providedToken.length === adminToken.length &&
        (() => {
          let diff = 0;
          for (let i = 0; i < adminToken.length; i += 1) {
            diff |= adminToken.charCodeAt(i) ^ providedToken.charCodeAt(i);
          }
          return diff === 0;
        })();

      if (parsed.data.force_sync && !hasAdminToken) {
        throw new HttpError(403, 'forbidden', 'force_sync requires an admin sync token.');
      }

      const stalePlaylists = allPlaylists.filter(
        (pl) => !isFreshTimestamp(pl.last_fetched_at, PLAYLIST_SYNC_TTL_MS),
      );
      const targetPlaylists = hasAdminToken
        ? parsed.data.force_sync
          ? allPlaylists
          : stalePlaylists
        : stalePlaylists.slice(0, 2);

      const stats = await syncPlaylistsFromYouTubeApi(admin, targetPlaylists, youtubeApiKey, {
        maxPagesPerPlaylist: hasAdminToken ? 2 : 1,
      });
      return jsonResponse(stats, 200, corsHeaders);
    }

    if (!llmApiKey) {
      throw new HttpError(503, 'service_unavailable', 'LLM_API_KEY is not configured.');
    }

    const interest = parsed.data.interest?.trim().toLowerCase();
    const targetCefr = parsed.data.target_cefr ?? 'B2';
    const excludeSet = new Set(parsed.data.exclude_video_ids ?? []);
    const requestedPlaylistIds = parsed.data.playlist_ids ?? [];

    // Exclude clips/videos this learner has already seen/watched in parallel (RLS-scoped).
    // Also fetch curated playlists in parallel when not targeting an explicit video_id.
    const seenItemsPromise = supabase
      .from('user_seen_items')
      .select('clip_id')
      .eq('user_id', user.id)
      .eq('item_kind', 'clip')
      .not('clip_id', 'is', null)
      .limit(200);
    const watchedVideosPromise = supabase
      .from('user_watched_videos')
      .select('youtube_video_id')
      .eq('user_id', user.id)
      .eq('is_watched', true)
      .limit(500);
    const playlistsPromise = !parsed.data.video_id
      ? (() => {
          let playlistQuery = admin
            .from('youtube_playlists')
            .select(
              'id, playlist_id, channel_id, title, channel_title, cefr_level, accent_region, topic_tags, last_fetched_at',
            )
            .eq('cefr_level', targetCefr)
            .eq('is_active', true);
          if (requestedPlaylistIds.length > 0) {
            playlistQuery = playlistQuery.in('playlist_id', requestedPlaylistIds);
          }
          return playlistQuery;
        })()
      : Promise.resolve(null);

    const [seenRes, watchedRes, playlistsRes] = await Promise.all([
      seenItemsPromise,
      watchedVideosPromise,
      playlistsPromise,
    ]);

    const seenClipIds = ((seenRes.data ?? []) as Array<{ clip_id: string | null }>)
      .map((r) => r.clip_id)
      .filter((id): id is string => Boolean(id));
    if (seenClipIds.length > 0) {
      const { data: seenClipVideos } = await admin
        .from('listening_clips')
        .select('youtube_video_id')
        .in('id', seenClipIds);
      for (const row of (seenClipVideos ?? []) as Array<{ youtube_video_id: string }>) {
        excludeSet.add(row.youtube_video_id);
      }
    }

    for (const row of (watchedRes.data ?? []) as Array<{ youtube_video_id: string }>) {
      excludeSet.add(row.youtube_video_id);
    }

    // 1. DB cache-first path for explicit video_id requests (zero external calls on cache hit)
    if (parsed.data.video_id) {
      const { data: existingClipData } = await admin
        .from('listening_clips')
        .select('*')
        .eq('youtube_video_id', parsed.data.video_id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const existingClip = existingClipData as ClipRow | null;
      if (existingClip) {
        const { data: existingQData } = await admin
          .from('listening_questions')
          .select('*')
          .eq('clip_id', existingClip.id)
          .eq('target_cefr', targetCefr)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const existingQ = existingQData as QuestionRow | null;
        if (existingQ && existingQ.model_used !== 'deterministic-fallback') {
          return jsonResponse(buildCachedResponse(existingClip, existingQ), 200, corsHeaders);
        }

        const { validated, modelUsed } = await generateVerifiedQuestions({
          videoId: existingClip.youtube_video_id,
          title: existingClip.title,
          wpm: Number(existingClip.wpm),
          durationSec: Number(existingClip.duration_sec),
          sourceDurationSec:
            existingClip.source_duration_sec !== null &&
            existingClip.source_duration_sec !== undefined
              ? Number(existingClip.source_duration_sec)
              : null,
          transcriptText: existingClip.transcript_text,
          llmSecret: llmApiKey,
          targetCefr,
          catalogCefr: existingClip.verified_cefr,
        });

        const cacheHash = await sha256Hex(
          `lq:v2:${existingClip.youtube_video_id}:${existingClip.start_sec}:${existingClip.end_sec}:${existingClip.verified_cefr}:${targetCefr}`,
        );
        const { data: qRow, error: qError } = await admin
          .from('listening_questions')
          .upsert(
            {
              clip_id: existingClip.id,
              target_cefr: targetCefr,
              cache_hash: cacheHash,
              questions_json: validated.questions,
              summary_prompt: validated.summaryPrompt,
              model_used: modelUsed,
            },
            { onConflict: 'cache_hash' },
          )
          .select('*')
          .single();

        if (qError || !qRow) {
          console.error('youtube-pipeline:questions_upsert_failed', qError?.code ?? 'no_row');
          throw new HttpError(
            502,
            'storage_write_failed',
            'Failed to persist listening questions.',
          );
        }

        return jsonResponse(
          buildCachedResponse(existingClip, qRow as QuestionRow),
          200,
          corsHeaders,
        );
      }
    }

    if (!transcriptApiUrl || !transcriptApiKey) {
      throw new HttpError(
        503,
        'service_unavailable',
        'Pluggable transcript provider secrets are not configured.',
      );
    }

    const candidates: CandidateMeta[] = [];
    const seenVideoIds = new Set<string>();
    const pushCandidates = (list: CandidateMeta[]) => {
      for (const item of list) {
        if (excludeSet.has(item.videoId) || seenVideoIds.has(item.videoId)) continue;
        seenVideoIds.add(item.videoId);
        candidates.push(item);
      }
    };

    if (parsed.data.video_id) {
      const { data: catMetaData } = await admin
        .from('listening_video_catalog')
        .select(
          'playlist_id, channel_id, youtube_video_id, title, channel_title, accent_region, cefr_level, duration_sec, published_at, verified_embeddable_at, topic_tags',
        )
        .eq('youtube_video_id', parsed.data.video_id)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

      const catMeta = catMetaData as {
        playlist_id: string | null;
        channel_id: string | null;
        youtube_video_id: string;
        title: string;
        channel_title: string;
        accent_region: string;
        cefr_level: string;
        duration_sec: number | null;
        published_at: string | null;
        verified_embeddable_at: string | null;
        topic_tags: string[] | null;
      } | null;

      if (catMeta) {
        let playlistTitle: string | null = null;
        if (catMeta.playlist_id) {
          const { data: plRow } = await admin
            .from('youtube_playlists')
            .select('title')
            .eq('id', catMeta.playlist_id)
            .maybeSingle();
          playlistTitle = (plRow as { title?: string } | null)?.title ?? null;
        }
        candidates.push({
          videoId: catMeta.youtube_video_id,
          title: catMeta.title,
          channelUuid: catMeta.channel_id,
          playlistUuid: catMeta.playlist_id,
          playlistTitle,
          sourceDurationSec: catMeta.duration_sec,
          publishedAt: catMeta.published_at,
          verifiedEmbeddableAt: catMeta.verified_embeddable_at,
          catalogCefr: catMeta.cefr_level,
          fromCatalog: true,
          speakerLabel: catMeta.channel_title || 'Speaker',
          accentRegion: catMeta.accent_region || 'international',
          topicTags:
            catMeta.topic_tags && catMeta.topic_tags.length > 0
              ? catMeta.topic_tags
              : interest
                ? [interest]
                : ['general'],
        });
      } else {
        const explicitCheck = await filterEmbeddableVideoIds([parsed.data.video_id], youtubeApiKey);
        if (explicitCheck.blockedIds.length > 0) {
          await deactivateBlockedVideos(admin, explicitCheck.blockedIds);
          throw new HttpError(
            422,
            'video_unembeddable',
            'This video does not allow embedded playback.',
          );
        }

        let title = 'Real English Video';
        let speakerLabel = 'Speaker';
        let sourceDurationSec: number | null = null;
        let publishedAt: string | null = null;
        if (youtubeApiKey) {
          try {
            const metaRes = await fetch(
              `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${encodeURIComponent(parsed.data.video_id)}&key=${encodeURIComponent(youtubeApiKey)}`,
              { signal: AbortSignal.timeout(YOUTUBE_API_TIMEOUT_MS) },
            );
            if (metaRes.ok) {
              const metaJson = (await metaRes.json()) as {
                items?: Array<{
                  snippet?: { title?: string; channelTitle?: string; publishedAt?: string };
                  contentDetails?: { duration?: string };
                }>;
              };
              const firstItem = metaJson.items?.[0];
              if (firstItem?.snippet?.title) title = decodeHtmlEntities(firstItem.snippet.title);
              if (firstItem?.snippet?.channelTitle) {
                speakerLabel = decodeHtmlEntities(firstItem.snippet.channelTitle);
              }
              if (firstItem?.snippet?.publishedAt) {
                const pubMs = Date.parse(firstItem.snippet.publishedAt);
                if (Number.isFinite(pubMs)) publishedAt = new Date(pubMs).toISOString();
              }
              sourceDurationSec = parseIso8601DurationSec(firstItem?.contentDetails?.duration);
            }
          } catch {
            console.error('youtube-pipeline:explicit_video_meta_timeout', parsed.data.video_id);
          }
        }
        candidates.push({
          videoId: parsed.data.video_id,
          title,
          channelUuid: null,
          playlistUuid: null,
          playlistTitle: null,
          sourceDurationSec,
          publishedAt,
          verifiedEmbeddableAt: new Date().toISOString(),
          catalogCefr: null,
          fromCatalog: false,
          speakerLabel,
          accentRegion: 'international',
          topicTags: interest ? [interest] : ['general'],
        });
      }
    } else {
      // 2. Catalog-first: pull strictly from curated playlists matching targetCefr (2023+, 5-35 min)
      if (playlistsRes?.error) {
        console.error(
          'youtube-pipeline:playlist_query_failed',
          playlistsRes.error.code ?? 'db_error',
        );
      }

      const matchedPlaylists = (playlistsRes?.data ?? []) as PlaylistMetaRow[];
      const playlistByUuid = new Map(matchedPlaylists.map((p) => [p.id, p]));

      const fetchCatalogRows = async () => {
        if (matchedPlaylists.length === 0) return [];
        const playlistUuids = matchedPlaylists.map((p) => p.id);
        let catalogQuery = admin
          .from('listening_video_catalog')
          .select(
            'id, playlist_id, channel_id, youtube_video_id, title, channel_title, accent_region, cefr_level, duration_sec, published_at, verified_embeddable_at, playlist_position, topic_tags, is_active, transcript_unavailable, last_served_at',
          )
          .eq('cefr_level', targetCefr)
          .eq('is_active', true)
          .eq('transcript_unavailable', false)
          .gte('duration_sec', MIN_SOURCE_DURATION_SEC)
          .lte('duration_sec', MAX_SOURCE_DURATION_SEC)
          .gte('published_at', MIN_PUBLISHED_AT_ISO)
          .in('playlist_id', playlistUuids)
          .order('last_served_at', { ascending: true, nullsFirst: true })
          .order('published_at', { ascending: false })
          .limit(80);

        if (parsed.data.channel_ids && parsed.data.channel_ids.length > 0) {
          const { data: chMatchRows } = await admin
            .from('youtube_channels')
            .select('id')
            .in('channel_id', parsed.data.channel_ids)
            .eq('is_active', true);
          const chUuids = ((chMatchRows ?? []) as Array<{ id: string }>).map((r) => r.id);
          if (chUuids.length > 0) {
            catalogQuery = catalogQuery.in('channel_id', chUuids);
          }
        }

        const { data: catalogRows, error: catalogError } = await catalogQuery;
        if (catalogError) {
          console.error('youtube-pipeline:catalog_query_failed', catalogError.code ?? 'db_error');
        }
        return (catalogRows ?? []) as Array<{
          id: string;
          playlist_id: string;
          channel_id: string | null;
          youtube_video_id: string;
          title: string;
          channel_title: string;
          accent_region: string;
          cefr_level: string;
          duration_sec: number | null;
          published_at: string | null;
          verified_embeddable_at: string | null;
          playlist_position: number;
          topic_tags: string[] | null;
          is_active: boolean;
          transcript_unavailable: boolean;
          last_served_at: string | null;
        }>;
      };

      let catalogRows = await fetchCatalogRows();

      // Never block user requests on weekly playlist sync when catalog already has videos.
      if (youtubeApiKey && matchedPlaylists.length > 0) {
        const stalePlaylists = matchedPlaylists
          .filter((pl) => !isFreshTimestamp(pl.last_fetched_at, PLAYLIST_SYNC_TTL_MS))
          .slice(0, AUTO_SYNC_MAX_PLAYLISTS);
        if (stalePlaylists.length > 0) {
          if (catalogRows.length === 0) {
            await syncPlaylistsFromYouTubeApi(admin, stalePlaylists, youtubeApiKey, {
              maxPagesPerPlaylist: 1,
            });
            catalogRows = await fetchCatalogRows();
          } else {
            scheduleBackground(
              syncPlaylistsFromYouTubeApi(admin, stalePlaylists, youtubeApiKey, {
                maxPagesPerPlaylist: 1,
              }),
            );
          }
        }
      }

      if (matchedPlaylists.length > 0) {
        const normalizedCatalog: CatalogVideoRow[] = [];
        for (const row of catalogRows) {
          const pl = playlistByUuid.get(row.playlist_id);
          if (!pl) continue;
          normalizedCatalog.push({
            id: row.id,
            playlist_uuid: pl.id,
            playlist_external_id: pl.playlist_id,
            playlist_title: pl.title,
            channel_uuid: row.channel_id,
            youtube_video_id: row.youtube_video_id,
            title: row.title,
            channel_title: row.channel_title,
            accent_region: row.accent_region || pl.accent_region || 'international',
            cefr_level: row.cefr_level,
            duration_sec: row.duration_sec,
            published_at: row.published_at,
            verified_embeddable_at: row.verified_embeddable_at,
            playlist_position: row.playlist_position,
            topic_tags: row.topic_tags,
            is_active: row.is_active,
            transcript_unavailable: row.transcript_unavailable,
            last_served_at: row.last_served_at,
          });
        }

        const rankedCatalog = selectCatalogCandidates(normalizedCatalog, {
          targetCefr,
          requestedPlaylistIds,
          excludeVideoIds: excludeSet,
          limit: 12,
        });

        pushCandidates(
          rankedCatalog.map((row) => ({
            videoId: row.youtube_video_id,
            title: row.title,
            channelUuid: row.channel_uuid,
            playlistUuid: row.playlist_uuid,
            playlistTitle: row.playlist_title,
            sourceDurationSec: row.duration_sec,
            publishedAt: row.published_at,
            verifiedEmbeddableAt: row.verified_embeddable_at ?? null,
            catalogCefr: row.cefr_level,
            fromCatalog: true,
            speakerLabel: row.channel_title,
            accentRegion: row.accent_region,
            topicTags:
              row.topic_tags && row.topic_tags.length > 0 ? row.topic_tags : ['listening'],
          })),
        );
      }

      if (candidates.length === 0) {
        throw new HttpError(
          404,
          'no_candidates',
          `No unseen 2023+ (5-35 min) ${targetCefr} videos matched the selected playlist.`,
        );
      }
    }

    // Trust catalog videos verified embeddable within 7 days (zero daily API latency/quota burn).
    const needsEmbedCheck = candidates
      .filter((c) => !isFreshTimestamp(c.verifiedEmbeddableAt, PLAYLIST_SYNC_TTL_MS))
      .map((c) => c.videoId);
    if (needsEmbedCheck.length > 0) {
      const embedCheck = await filterEmbeddableVideoIds(needsEmbedCheck, youtubeApiKey);
      if (embedCheck.blockedIds.length > 0) {
        await deactivateBlockedVideos(admin, embedCheck.blockedIds);
      }
      const blockedSet = new Set(embedCheck.blockedIds);
      const embeddableCandidates = candidates.filter((c) => !blockedSet.has(c.videoId));
      candidates.length = 0;
      candidates.push(...embeddableCandidates);

      const verifiedNow = Array.from(embedCheck.embeddableIds);
      if (verifiedNow.length > 0) {
        await admin
          .from('listening_video_catalog')
          .update({ verified_embeddable_at: new Date().toISOString() })
          .in('youtube_video_id', verifiedNow);
      }
    }

    if (candidates.length === 0) {
      throw new HttpError(
        404,
        'no_candidates',
        `No embeddable 2023+ (5-35 min) ${targetCefr} videos were available in the selected playlist.`,
      );
    }

    // Check which candidate videos are already cached in DB (strictly matching targetCefr)
    const candidateIds = candidates.map((c) => c.videoId);
    const cachedByVideoId = new Map<string, ClipRow>();
    if (candidateIds.length > 0) {
      const { data: cachedRows } = await admin
        .from('listening_clips')
        .select('*')
        .eq('verified_cefr', targetCefr)
        .in('youtube_video_id', candidateIds);
      for (const row of (cachedRows ?? []) as ClipRow[]) {
        if (!cachedByVideoId.has(row.youtube_video_id)) {
          cachedByVideoId.set(row.youtube_video_id, row);
        }
      }
    }

    // Reuse any unseen cached clip with non-fallback questions BEFORE calling Supadata.
    const uncachedCandidates = candidates.filter((c) => !cachedByVideoId.has(c.videoId));
    const cachedFallbackCandidates = candidates.filter((c) => cachedByVideoId.has(c.videoId));
    if (cachedFallbackCandidates.length > 0 && !parsed.data.video_id) {
      for (const meta of cachedFallbackCandidates) {
        const cachedClip = cachedByVideoId.get(meta.videoId);
        if (!cachedClip) continue;
        const { data: qData } = await admin
          .from('listening_questions')
          .select('*')
          .eq('clip_id', cachedClip.id)
          .eq('target_cefr', targetCefr)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const cachedQ = qData as QuestionRow | null;
        if (cachedQ && cachedQ.model_used !== 'deterministic-fallback') {
          return jsonResponse(
            buildCachedResponse(cachedClip, cachedQ, meta.playlistTitle),
            200,
            corsHeaders,
          );
        }
      }
    }
    const liveQueue = [...uncachedCandidates, ...cachedFallbackCandidates].slice(
      0,
      MAX_LIVE_TRANSCRIPT_ATTEMPTS,
    );

    const isSupadata = transcriptApiUrl.includes('supadata.ai');
    let chosenCandidate: CandidateMeta | null = null;
    let sliced: SlicedEdgeTranscript | null = null;
    let fullTranscriptText = '';
    let rateLimited = false;
    let upstreamErrorCount = 0;
    let lastUpstreamStatus = 0;
    let validTranscriptCount = 0;

    for (let i = 0; i < liveQueue.length; i += 1) {
      const candidate = liveQueue[i];
      if (i > 0 && isSupadata) {
        await sleep(SUPADATA_MIN_INTERVAL_MS);
      }

      const reqSpec = buildTranscriptRequest(transcriptApiUrl, transcriptApiKey, candidate.videoId);
      let transcriptRes: Response;
      try {
        transcriptRes = await fetch(reqSpec.url, {
          headers: reqSpec.headers,
          signal: AbortSignal.timeout(TRANSCRIPT_FETCH_TIMEOUT_MS),
        });
      } catch {
        console.error('youtube-pipeline:transcript_timeout', candidate.videoId);
        upstreamErrorCount += 1;
        lastUpstreamStatus = 504;
        continue;
      }

      if (transcriptRes.status === 429) {
        const waitMs = parseRetryAfterMs(transcriptRes.headers.get('retry-after'));
        await sleep(waitMs);
        try {
          transcriptRes = await fetch(reqSpec.url, {
            headers: reqSpec.headers,
            signal: AbortSignal.timeout(TRANSCRIPT_FETCH_TIMEOUT_MS),
          });
        } catch {
          console.error('youtube-pipeline:transcript_timeout', candidate.videoId);
          upstreamErrorCount += 1;
          lastUpstreamStatus = 504;
          continue;
        }
        if (transcriptRes.status === 429) {
          console.error('youtube-pipeline:transcript_rate_limited', candidate.videoId);
          rateLimited = true;
          break;
        }
      }

      let transcriptPayload: unknown = null;
      if (transcriptRes.status === 202) {
        const accepted = (await transcriptRes.json().catch(() => null)) as {
          jobId?: unknown;
        } | null;
        const jobId = typeof accepted?.jobId === 'string' ? accepted.jobId.trim() : '';
        if (!jobId) {
          upstreamErrorCount += 1;
          lastUpstreamStatus = 202;
          continue;
        }
        const jobReq = buildTranscriptJobStatusRequest(transcriptApiUrl, transcriptApiKey, jobId);
        let completedPayload: unknown = null;
        for (let poll = 0; poll < ASYNC_JOB_MAX_POLLS; poll += 1) {
          await sleep(ASYNC_JOB_POLL_INTERVAL_MS);
          let pollRes: Response;
          try {
            pollRes = await fetch(jobReq.url, {
              headers: jobReq.headers,
              signal: AbortSignal.timeout(TRANSCRIPT_FETCH_TIMEOUT_MS),
            });
          } catch {
            console.error('youtube-pipeline:transcript_poll_timeout', candidate.videoId);
            break;
          }
          if (pollRes.status === 429) {
            console.error('youtube-pipeline:transcript_rate_limited', candidate.videoId);
            rateLimited = true;
            break;
          }
          if (!pollRes.ok) {
            console.error('youtube-pipeline:transcript_poll_failed', pollRes.status, candidate.videoId);
            break;
          }
          const pollJson = (await pollRes.json().catch(() => null)) as {
            status?: unknown;
            content?: unknown;
          } | null;
          if (!pollJson) continue;
          if (pollJson.status === 'failed') {
            break;
          }
          if (pollJson.status === 'completed' || Array.isArray(pollJson.content)) {
            completedPayload = pollJson;
            break;
          }
        }
        if (rateLimited) break;
        if (!completedPayload) {
          upstreamErrorCount += 1;
          lastUpstreamStatus = 202;
          continue;
        }
        transcriptPayload = completedPayload;
      } else if (transcriptRes.status === 206) {
        console.error('youtube-pipeline:transcript_unavailable', 206, candidate.videoId);
        if (candidate.fromCatalog) {
          await admin
            .from('listening_video_catalog')
            .update({ transcript_unavailable: true })
            .eq('youtube_video_id', candidate.videoId);
        }
        continue;
      } else if (!transcriptRes.ok) {
        console.error('youtube-pipeline:transcript_failed', transcriptRes.status, candidate.videoId);
        if (transcriptRes.status === 404 && candidate.fromCatalog) {
          await admin
            .from('listening_video_catalog')
            .update({ transcript_unavailable: true })
            .eq('youtube_video_id', candidate.videoId);
        }
        if (transcriptRes.status !== 404) {
          upstreamErrorCount += 1;
          lastUpstreamStatus = transcriptRes.status;
        }
        continue;
      } else {
        transcriptPayload = (await transcriptRes.json().catch(() => null)) as unknown;
      }

      const rawSegments = parseTranscriptSegments(transcriptPayload);
      if (rawSegments.length > 0) {
        validTranscriptCount += 1;
      }
      const maybeSlice = slice45to90(rawSegments);
      if (maybeSlice) {
        chosenCandidate = candidate;
        sliced = maybeSlice;
        fullTranscriptText = buildFullVideoQuestionTranscript(rawSegments, 4200) || maybeSlice.text;
        break;
      }
    }

    // Fallback to any non-excluded DB-cached clip if live transcript ingestion failed
    if (!chosenCandidate || !sliced) {
      const fallbackMeta = cachedFallbackCandidates[0];
      const fallbackClip = fallbackMeta ? cachedByVideoId.get(fallbackMeta.videoId) : undefined;
      if (fallbackClip) {
        const { data: qData } = await admin
          .from('listening_questions')
          .select('*')
          .eq('clip_id', fallbackClip.id)
          .eq('target_cefr', targetCefr)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const cachedQ = qData as QuestionRow | null;
        if (cachedQ && cachedQ.model_used !== 'deterministic-fallback') {
          if (fallbackClip.channel_id) {
            const { error: touchErr } = await admin
              .from('youtube_channels')
              .update({ last_fetched_at: new Date().toISOString() })
              .eq('id', fallbackClip.channel_id);
            if (touchErr) {
              console.error('youtube-pipeline:channel_touch_failed', touchErr.code ?? 'db_error');
            }
          }
          return jsonResponse(buildCachedResponse(fallbackClip, cachedQ), 200, corsHeaders);
        }

        const { validated, modelUsed } = await generateVerifiedQuestions({
          videoId: fallbackClip.youtube_video_id,
          title: fallbackClip.title,
          wpm: Number(fallbackClip.wpm),
          durationSec: Number(fallbackClip.duration_sec),
          sourceDurationSec:
            fallbackClip.source_duration_sec !== null &&
            fallbackClip.source_duration_sec !== undefined
              ? Number(fallbackClip.source_duration_sec)
              : null,
          transcriptText: fallbackClip.transcript_text,
          llmSecret: llmApiKey,
          targetCefr,
          catalogCefr: fallbackClip.verified_cefr,
        });

        const cacheHash = await sha256Hex(
          `lq:v2:${fallbackClip.youtube_video_id}:${fallbackClip.start_sec}:${fallbackClip.end_sec}:${fallbackClip.verified_cefr}:${targetCefr}`,
        );
        const { data: qRow, error: qError } = await admin
          .from('listening_questions')
          .upsert(
            {
              clip_id: fallbackClip.id,
              target_cefr: targetCefr,
              cache_hash: cacheHash,
              questions_json: validated.questions,
              summary_prompt: validated.summaryPrompt,
              model_used: modelUsed,
            },
            { onConflict: 'cache_hash' },
          )
          .select('*')
          .single();

        if (qError || !qRow) {
          console.error('youtube-pipeline:questions_upsert_failed', qError?.code ?? 'no_row');
          throw new HttpError(
            502,
            'storage_write_failed',
            'Failed to persist listening questions.',
          );
        }

        if (fallbackClip.channel_id) {
          const { error: touchErr } = await admin
            .from('youtube_channels')
            .update({ last_fetched_at: new Date().toISOString() })
            .eq('id', fallbackClip.channel_id);
          if (touchErr) {
            console.error('youtube-pipeline:channel_touch_failed', touchErr.code ?? 'db_error');
          }
        }

        return jsonResponse(
          buildCachedResponse(fallbackClip, qRow as QuestionRow),
          200,
          corsHeaders,
        );
      }

      if (rateLimited) {
        throw new HttpError(
          429,
          'transcript_rate_limited',
          'YouTube transcript provider rate limit or quota reached. Wait a few seconds and retry.',
        );
      }
      if (upstreamErrorCount > 0 && validTranscriptCount === 0) {
        throw new HttpError(
          502,
          'upstream_transcript_error',
          `Transcript provider failed (HTTP ${lastUpstreamStatus}).`,
        );
      }
      throw new HttpError(
        422,
        'invalid_clip_duration',
        'No candidate video yielded a valid 45-90s English transcript slice.',
      );
    }

    const rawWpm = Math.round(
      (sliced.text.split(/\s+/).filter(Boolean).length / sliced.durationSec) * 60,
    );
    const wpm = Math.max(40, Math.min(300, rawWpm));
    const spm = Math.max(
      60,
      Math.min(450, Math.round((countApproxSyllables(sliced.text) / sliced.durationSec) * 60)),
    );
    const lexicalCoverage = estimateLexicalCoverageEdge(sliced.text);
    const reductionWindows = extractEdgeReductionWindows(sliced.segments, sliced.startSec);

    const { validated: validatedData, modelUsed: activeModel } = await generateVerifiedQuestions({
      videoId: chosenCandidate.videoId,
      title: chosenCandidate.title,
      wpm,
      durationSec: sliced.durationSec,
      sourceDurationSec: chosenCandidate.sourceDurationSec,
      transcriptText: fullTranscriptText,
      llmSecret: llmApiKey,
      targetCefr,
      catalogCefr: chosenCandidate.catalogCefr,
    });

    const difficulty = validatedData.difficultyVerification;
    const assignedCefr = chosenCandidate.catalogCefr ?? difficulty.verifiedCefr;
    const contentHash = await sha256Hex(
      `clip:${chosenCandidate.videoId}:${sliced.startSec}:${sliced.endSec}:${assignedCefr}`,
    );
    const cacheHash = await sha256Hex(
      `lq:v2:${chosenCandidate.videoId}:${sliced.startSec}:${sliced.endSec}:${assignedCefr}:${targetCefr}`,
    );

    // Do NOT pass generated column `duration_sec` on insert/upsert.
    const { data: clipRow, error: clipError } = await admin
      .from('listening_clips')
      .upsert(
        {
          channel_id: chosenCandidate.channelUuid,
          playlist_id: chosenCandidate.playlistUuid,
          youtube_video_id: chosenCandidate.videoId,
          title: chosenCandidate.title,
          speaker_label: chosenCandidate.speakerLabel,
          accent_region: chosenCandidate.accentRegion,
          start_sec: sliced.startSec,
          end_sec: sliced.endSec,
          source_duration_sec: chosenCandidate.sourceDurationSec,
          published_at: chosenCandidate.publishedAt,
          transcript_text: fullTranscriptText,
          transcript_segments: sliced.segments,
          transcript_source: 'third_party_api',
          wpm,
          spm,
          lexical_coverage: lexicalCoverage,
          speaker_count: 1,
          reduction_windows: reductionWindows,
          slang_density_score: difficulty.slangDensityScore,
          idiom_count: difficulty.idiomCount,
          verified_cefr: assignedCefr,
          topic_tags: chosenCandidate.topicTags,
          content_hash: contentHash,
        },
        { onConflict: 'content_hash' },
      )
      .select('*')
      .single();

    if (clipError || !clipRow) {
      console.error('youtube-pipeline:clip_upsert_failed', clipError?.code ?? 'no_row');
      throw new HttpError(502, 'storage_write_failed', 'Failed to persist listening clip.');
    }

    const { data: qRow, error: qError } = await admin
      .from('listening_questions')
      .upsert(
        {
          clip_id: clipRow.id as string,
          target_cefr: targetCefr,
          cache_hash: cacheHash,
          questions_json: validatedData.questions,
          summary_prompt: validatedData.summaryPrompt,
          model_used: activeModel,
        },
        { onConflict: 'cache_hash' },
      )
      .select('*')
      .single();

    if (qError || !qRow) {
      console.error('youtube-pipeline:questions_upsert_failed', qError?.code ?? 'no_row');
      throw new HttpError(502, 'storage_write_failed', 'Failed to persist listening questions.');
    }

    const nowIso = new Date().toISOString();
    const touchTasks: Promise<unknown>[] = [];
    if (chosenCandidate.fromCatalog) {
      touchTasks.push(
        Promise.resolve(
          admin
            .from('listening_video_catalog')
            .update({ last_served_at: nowIso })
            .eq('youtube_video_id', chosenCandidate.videoId),
        ).then(({ error: catTouchErr }) => {
          if (catTouchErr) {
            console.error('youtube-pipeline:catalog_touch_failed', catTouchErr.code ?? 'db_error');
          }
        }),
      );
    }
    if (chosenCandidate.channelUuid) {
      touchTasks.push(
        Promise.resolve(
          admin
            .from('youtube_channels')
            .update({ last_fetched_at: nowIso })
            .eq('id', chosenCandidate.channelUuid),
        ).then(({ error: touchErr }) => {
          if (touchErr) {
            console.error('youtube-pipeline:channel_touch_failed', touchErr.code ?? 'db_error');
          }
        }),
      );
    }
    if (touchTasks.length > 0) {
      scheduleBackground(Promise.all(touchTasks));
    }

    const clip = serializeClip(
      clipRow as ClipRow,
      sliced.segments,
      chosenCandidate.topicTags,
      spm,
      lexicalCoverage,
      reductionWindows,
      chosenCandidate.playlistTitle,
    );

    const questionSet = {
      id: qRow.id as string,
      clipId: qRow.clip_id as string,
      targetCefr: qRow.target_cefr as string,
      cacheHash: qRow.cache_hash as string,
      questions: validatedData.questions,
      summaryPrompt: validatedData.summaryPrompt,
      modelUsed: activeModel,
    };

    return jsonResponse(
      {
        clip,
        questionSet,
        videoId: chosenCandidate.videoId,
        title: chosenCandidate.title,
        startSec: sliced.startSec,
        endSec: sliced.endSec,
        durationSec: sliced.durationSec,
        wpm,
        transcriptText: fullTranscriptText,
        segments: sliced.segments,
        ...validatedData,
        modelUsed: activeModel,
      },
      200,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
