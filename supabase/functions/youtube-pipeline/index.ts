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
  buildTranscriptJobStatusRequest,
  buildTranscriptRequest,
  decodeHtmlEntities,
  isWatchHtmlEmbeddable,
  parseTranscriptSegments,
  parseYoutubeVideoStatusEmbeddable,
  rankDedicatedChannels,
  selectCatalogCandidates,
  slice45to90,
  type CatalogVideoRow,
  type DedicatedChannelRow,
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
  title: string;
  cefr_level: string;
  accent_region: string;
}

const TRANSIENT_LLM_STATUSES = new Set([429, 500, 502, 503, 504]);
const LLM_FETCH_TIMEOUT_MS = 8_000;
const TRANSCRIPT_FETCH_TIMEOUT_MS = 10_000;
const EMBED_CHECK_TIMEOUT_MS = 6_000;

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
            'User-Agent': 'Mozilla/5.0 (compatible; CadenceCoach/1.0)',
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

interface QuestionRow {
  id: string;
  clip_id: string;
  target_cefr: string;
  cache_hash: string;
  questions_json: unknown;
  summary_prompt: string;
  model_used: string;
}

const SUPADATA_MIN_INTERVAL_MS = 1100;
const MAX_LIVE_TRANSCRIPT_ATTEMPTS = 4;
const ASYNC_JOB_MAX_POLLS = 3;
const ASYNC_JOB_POLL_INTERVAL_MS = 1200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    'Assess BOTH WPM and slang/idiom density to assign verifiedCefr (A1-C2), and generate 2-5 implicit-meaning listening questions plus summaryPrompt.',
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
                wpm: params.wpm,
                durationSec: params.durationSec,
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

    if (!llmApiKey) {
      throw new HttpError(503, 'service_unavailable', 'LLM_API_KEY is not configured.');
    }

    const admin = createServiceWriteClient();
    const interest = parsed.data.interest?.trim().toLowerCase();
    const targetCefr = parsed.data.target_cefr ?? 'B2';
    const excludeSet = new Set(parsed.data.exclude_video_ids ?? []);
    const requestedPlaylistIds = parsed.data.playlist_ids ?? [];

    // Exclude clips this learner has already seen using the caller's RLS-scoped client.
    const { data: seenRows } = await supabase
      .from('user_seen_items')
      .select('clip_id')
      .eq('user_id', user.id)
      .eq('item_kind', 'clip')
      .not('clip_id', 'is', null)
      .limit(200);
    const seenClipIds = ((seenRows ?? []) as Array<{ clip_id: string | null }>)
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

    // 1. DB cache-first path for explicit video_id requests
    if (parsed.data.video_id) {
      const explicitCheck = await filterEmbeddableVideoIds([parsed.data.video_id], youtubeApiKey);
      if (explicitCheck.blockedIds.length > 0) {
        await deactivateBlockedVideos(admin, explicitCheck.blockedIds);
        throw new HttpError(
          422,
          'video_unembeddable',
          'This video does not allow embedded playback.',
        );
      }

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

        if (existingQData) {
          return jsonResponse(
            buildCachedResponse(existingClip, existingQData as QuestionRow),
            200,
            corsHeaders,
          );
        }

        const { validated, modelUsed } = await generateVerifiedQuestions({
          videoId: existingClip.youtube_video_id,
          title: existingClip.title,
          wpm: Number(existingClip.wpm),
          durationSec: Number(existingClip.duration_sec),
          transcriptText: existingClip.transcript_text,
          llmSecret: llmApiKey,
          targetCefr,
          catalogCefr: existingClip.verified_cefr,
        });

        const cacheHash = await sha256Hex(
          `lq:${existingClip.youtube_video_id}:${existingClip.start_sec}:${existingClip.end_sec}:${existingClip.verified_cefr}:${targetCefr}`,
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
      let title = 'Real English Clip';
      let speakerLabel = 'Speaker';
      if (youtubeApiKey) {
        const metaRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${encodeURIComponent(parsed.data.video_id)}&key=${youtubeApiKey}`,
        );
        if (metaRes.ok) {
          const metaJson = (await metaRes.json()) as {
            items?: Array<{ snippet?: { title?: string; channelTitle?: string } }>;
          };
          const snippet = metaJson.items?.[0]?.snippet;
          if (snippet?.title) title = decodeHtmlEntities(snippet.title);
          if (snippet?.channelTitle) speakerLabel = decodeHtmlEntities(snippet.channelTitle);
        }
      }
      candidates.push({
        videoId: parsed.data.video_id,
        title,
        channelUuid: null,
        playlistUuid: null,
        playlistTitle: null,
        sourceDurationSec: null,
        catalogCefr: null,
        fromCatalog: false,
        speakerLabel,
        accentRegion: 'international',
        topicTags: interest ? [interest] : ['general'],
      });
    } else {
      // 2. Catalog-first: pull strictly from curated playlists matching targetCefr (incl. long videos).
      let playlistQuery = admin
        .from('youtube_playlists')
        .select('id, playlist_id, title, cefr_level, accent_region')
        .eq('cefr_level', targetCefr)
        .eq('is_active', true);

      if (requestedPlaylistIds.length > 0) {
        playlistQuery = playlistQuery.in('playlist_id', requestedPlaylistIds);
      }

      const { data: playlistRows, error: playlistError } = await playlistQuery;
      if (playlistError) {
        console.error('youtube-pipeline:playlist_query_failed', playlistError.code ?? 'db_error');
      }

      const matchedPlaylists = (playlistRows ?? []) as PlaylistMetaRow[];
      const playlistByUuid = new Map(matchedPlaylists.map((p) => [p.id, p]));

      if (matchedPlaylists.length > 0) {
        const playlistUuids = matchedPlaylists.map((p) => p.id);
        let catalogQuery = admin
          .from('listening_video_catalog')
          .select(
            'id, playlist_id, channel_id, youtube_video_id, title, channel_title, accent_region, cefr_level, duration_sec, playlist_position, topic_tags, is_active, transcript_unavailable, last_served_at',
          )
          .eq('cefr_level', targetCefr)
          .eq('is_active', true)
          .eq('transcript_unavailable', false)
          .in('playlist_id', playlistUuids)
          .order('last_served_at', { ascending: true, nullsFirst: true })
          .order('playlist_position', { ascending: true })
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

        const normalizedCatalog: CatalogVideoRow[] = [];
        for (const row of (catalogRows ?? []) as Array<{
          id: string;
          playlist_id: string;
          channel_id: string | null;
          youtube_video_id: string;
          title: string;
          channel_title: string;
          accent_region: string;
          cefr_level: string;
          duration_sec: number | null;
          playlist_position: number;
          topic_tags: string[] | null;
          is_active: boolean;
          transcript_unavailable: boolean;
          last_served_at: string | null;
        }>) {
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
            catalogCefr: row.cefr_level,
            fromCatalog: true,
            speakerLabel: row.channel_title,
            accentRegion: row.accent_region,
            topicTags:
              row.topic_tags && row.topic_tags.length > 0 ? row.topic_tags : ['listening'],
          })),
        );
      }

      // 3. Channel-level fallback ONLY when the curated catalog has 0 rows for targetCefr.
      if (candidates.length === 0) {
        if (!youtubeApiKey) {
          throw new HttpError(
            404,
            'no_candidates',
            `No curated ${targetCefr} English-listening playlist videos are available yet.`,
          );
        }

        const { data: channelRows, error: channelError } = await admin
          .from('youtube_channels')
          .select('id, channel_id, title, topic_tags, accent_region, base_cefr_hint, last_fetched_at')
          .eq('is_active', true);

        if (channelError) {
          console.error('youtube-pipeline:channel_query_failed', channelError.code ?? 'db_error');
        }

        const strictLevelChannels = ((channelRows ?? []) as DedicatedChannelRow[]).filter(
          (ch) => (ch.base_cefr_hint ?? '').toUpperCase() === targetCefr,
        );
        const orderedChannels = rankDedicatedChannels(strictLevelChannels, {
          targetCefr,
          interest,
          requestedChannelIds: parsed.data.channel_ids,
        });

        if (orderedChannels.length === 0) {
          throw new HttpError(
            404,
            'no_candidates',
            `No active ${targetCefr} dedicated English-learning channels matched.`,
          );
        }

        // Use YouTube Data API v3 strictly for metadata search within level-matched channels (no duration cap).
        const runSearch = async (channel: DedicatedChannelRow, mode: 'listening' | 'popular') => {
          const params = new URLSearchParams({
            part: 'snippet',
            type: 'video',
            channelId: channel.channel_id,
            videoEmbeddable: 'true',
            videoCaption: 'closedCaption',
            relevanceLanguage: 'en',
            maxResults: String(Math.max(parsed.data.max_candidates, 8)),
            key: youtubeApiKey,
          });
          if (mode === 'listening') {
            params.set('q', 'listening');
            params.set('order', 'relevance');
          } else {
            params.set('order', 'viewCount');
          }

          const searchRes = await fetch(
            `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
          );
          if (!searchRes.ok) {
            console.error('youtube-pipeline:search_failed', searchRes.status, channel.channel_id);
            throw new HttpError(502, 'upstream_youtube_error', 'YouTube metadata lookup failed.');
          }
          const searchJson = (await searchRes.json()) as {
            items?: Array<{
              id?: { videoId?: string };
              snippet?: { title?: string; channelTitle?: string };
            }>;
          };
          return (searchJson.items ?? [])
            .filter((item) => Boolean(item.id?.videoId))
            .map((item) => ({
              videoId: item.id!.videoId!,
              title: decodeHtmlEntities(item.snippet?.title ?? 'English Listening Lesson'),
              channelUuid: channel.id,
              playlistUuid: null,
              playlistTitle: null,
              sourceDurationSec: null,
              catalogCefr: targetCefr,
              fromCatalog: false,
              speakerLabel:
                channel.title || decodeHtmlEntities(item.snippet?.channelTitle ?? 'Speaker'),
              accentRegion: channel.accent_region ?? 'international',
              topicTags:
                channel.topic_tags && channel.topic_tags.length > 0
                  ? channel.topic_tags
                  : [interest ?? 'listening'],
            }));
        };

        for (const ch of orderedChannels.slice(0, 3)) {
          const beforeCount = candidates.length;
          pushCandidates(await runSearch(ch, 'listening'));
          if (candidates.length - beforeCount < 3) {
            pushCandidates(await runSearch(ch, 'popular'));
          }
          if (candidates.length >= 4) break;
        }
      }

      if (candidates.length === 0) {
        throw new HttpError(
          404,
          'no_candidates',
          `No embeddable ${targetCefr} English-listening videos matched the selected playlist.`,
        );
      }
    }

    // Verify all candidates allow public embedded playback and self-heal blocked rows.
    const embedCheck = await filterEmbeddableVideoIds(
      candidates.map((c) => c.videoId),
      youtubeApiKey,
    );
    if (embedCheck.blockedIds.length > 0) {
      await deactivateBlockedVideos(admin, embedCheck.blockedIds);
    }
    const embeddableCandidates = candidates.filter((c) => embedCheck.embeddableIds.has(c.videoId));
    candidates.length = 0;
    candidates.push(...embeddableCandidates);

    if (candidates.length === 0) {
      throw new HttpError(
        404,
        'no_candidates',
        `No embeddable ${targetCefr} English-listening videos were available in the selected playlist.`,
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

    // Prefer un-cached videos first to grow the listening library
    const uncachedCandidates = candidates.filter((c) => !cachedByVideoId.has(c.videoId));
    const cachedFallbackCandidates = candidates.filter((c) => cachedByVideoId.has(c.videoId));
    const liveQueue = [...uncachedCandidates, ...cachedFallbackCandidates].slice(
      0,
      MAX_LIVE_TRANSCRIPT_ATTEMPTS,
    );

    const isSupadata = transcriptApiUrl.includes('supadata.ai');
    let chosenCandidate: CandidateMeta | null = null;
    let sliced: SlicedEdgeTranscript | null = null;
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

        if (qData) {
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
            buildCachedResponse(fallbackClip, qData as QuestionRow),
            200,
            corsHeaders,
          );
        }

        const { validated, modelUsed } = await generateVerifiedQuestions({
          videoId: fallbackClip.youtube_video_id,
          title: fallbackClip.title,
          wpm: Number(fallbackClip.wpm),
          durationSec: Number(fallbackClip.duration_sec),
          transcriptText: fallbackClip.transcript_text,
          llmSecret: llmApiKey,
          targetCefr,
          catalogCefr: fallbackClip.verified_cefr,
        });

        const cacheHash = await sha256Hex(
          `lq:${fallbackClip.youtube_video_id}:${fallbackClip.start_sec}:${fallbackClip.end_sec}:${fallbackClip.verified_cefr}:${targetCefr}`,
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
      transcriptText: sliced.text,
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
      `lq:${chosenCandidate.videoId}:${sliced.startSec}:${sliced.endSec}:${assignedCefr}:${targetCefr}`,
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
          transcript_text: sliced.text,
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
    if (chosenCandidate.fromCatalog) {
      const { error: catTouchErr } = await admin
        .from('listening_video_catalog')
        .update({ last_served_at: nowIso })
        .eq('youtube_video_id', chosenCandidate.videoId);
      if (catTouchErr) {
        console.error('youtube-pipeline:catalog_touch_failed', catTouchErr.code ?? 'db_error');
      }
    }
    if (chosenCandidate.playlistUuid) {
      const { error: plTouchErr } = await admin
        .from('youtube_playlists')
        .update({ last_fetched_at: nowIso })
        .eq('id', chosenCandidate.playlistUuid);
      if (plTouchErr) {
        console.error('youtube-pipeline:playlist_touch_failed', plTouchErr.code ?? 'db_error');
      }
    }
    if (chosenCandidate.channelUuid) {
      const { error: touchErr } = await admin
        .from('youtube_channels')
        .update({ last_fetched_at: nowIso })
        .eq('id', chosenCandidate.channelUuid);
      if (touchErr) {
        console.error('youtube-pipeline:channel_touch_failed', touchErr.code ?? 'db_error');
      }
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
        transcriptText: sliced.text,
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
