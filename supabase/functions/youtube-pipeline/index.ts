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
  buildTranscriptJobStatusRequest,
  buildTranscriptRequest,
  decodeHtmlEntities,
  parseTranscriptSegments,
  rankDedicatedChannels,
  slice45to90,
  type DedicatedChannelRow,
  type RawSegment,
  type SlicedEdgeTranscript,
} from '../_shared/transcript.ts';

interface CandidateMeta {
  videoId: string;
  title: string;
  channelUuid: string | null;
  speakerLabel: string;
  accentRegion: string;
  topicTags: string[];
}

interface ClipRow {
  id: string;
  channel_id: string | null;
  youtube_video_id: string;
  title: string;
  speaker_label: string;
  accent_region: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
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

function buildCachedResponse(clipRow: ClipRow, qRow: QuestionRow) {
  const segments = clipRow.transcript_segments ?? [];
  const clip = serializeClip(
    clipRow,
    segments,
    clipRow.topic_tags ?? ['general'],
    Number(clipRow.spm ?? 180),
    Number(clipRow.lexical_coverage ?? 0.9),
    clipRow.reduction_windows ?? [],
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
}): Promise<{
  validated: ReturnType<typeof ListeningQuestionsOutputSchema.parse>;
  modelUsed: string;
}> {
  const chatUrl = buildChatCompletionsUrl();
  let activeModel = resolveModelName('FAST_MODEL');
  let usedFallbackModel = false;

  const baseSystemPrompt = [
    'Assess BOTH WPM and slang/idiom density to assign verifiedCefr (A1-C2), and generate 2-5 implicit-meaning listening questions plus summaryPrompt.',
    buildSchemaPromptAppendix('listening_questions'),
  ].join('\n\n');

  let schemaAttempt = 0;
  while (schemaAttempt < 2) {
    const llmRes = await fetch(chatUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.llmSecret}`,
        'Content-Type': 'application/json',
      },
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

      if (llmRes.status === 404 && !usedFallbackModel) {
        const fallbackModel = resolveFallbackModelName(activeModel, 'FAST_MODEL');
        if (fallbackModel) {
          activeModel = fallbackModel;
          usedFallbackModel = true;
          continue;
        }
      }

      throw new HttpError(
        502,
        'upstream_llm_error',
        llmRes.status === 404
          ? `Clip verification LLM returned 404 for model "${activeModel}" at ${summary.hostPath}. Check LLM_BASE_URL and LLM_FAST_MODEL in Supabase Secrets.`
          : `Clip difficulty verification failed (HTTP ${llmRes.status}).`,
      );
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

  throw new HttpError(
    502,
    'invalid_llm_output',
    'Clip verification output failed schema validation.',
  );
}

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    await requireAuthenticatedUser(req);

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

    // 1. DB cache-first path for explicit video_id requests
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
        speakerLabel,
        accentRegion: 'international',
        topicTags: interest ? [interest] : ['general'],
      });
    } else {
      if (!youtubeApiKey) {
        throw new HttpError(503, 'service_unavailable', 'YOUTUBE_API_KEY is not configured.');
      }

      const { data: channelRows, error: channelError } = await admin
        .from('youtube_channels')
        .select('id, channel_id, title, topic_tags, accent_region, base_cefr_hint, last_fetched_at')
        .eq('is_active', true);

      if (channelError) {
        console.error('youtube-pipeline:channel_query_failed', channelError.code ?? 'db_error');
      }

      const activeChannels = (channelRows ?? []) as DedicatedChannelRow[];
      const orderedChannels = rankDedicatedChannels(activeChannels, {
        targetCefr,
        interest,
        requestedChannelIds: parsed.data.channel_ids,
      });

      if (orderedChannels.length === 0) {
        throw new HttpError(
          404,
          'no_candidates',
          'No active dedicated English-learning YouTube channels matched.',
        );
      }

      // Use YouTube Data API v3 strictly for metadata search within dedicated channels (never open/random).
      const runSearch = async (channel: DedicatedChannelRow, mode: 'listening' | 'popular') => {
        const params = new URLSearchParams({
          part: 'snippet',
          type: 'video',
          channelId: channel.channel_id,
          videoEmbeddable: 'true',
          videoCaption: 'closedCaption',
          videoDuration: 'medium',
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

      if (candidates.length === 0) {
        throw new HttpError(
          404,
          'no_candidates',
          'No embeddable English-learning clips matched the selected channel track.',
        );
      }
    }

    // Check which candidate videos are already cached in DB
    const candidateIds = candidates.map((c) => c.videoId);
    const cachedByVideoId = new Map<string, ClipRow>();
    if (candidateIds.length > 0) {
      const { data: cachedRows } = await admin
        .from('listening_clips')
        .select('*')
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
      let transcriptRes = await fetch(reqSpec.url, { headers: reqSpec.headers });

      if (transcriptRes.status === 429) {
        const waitMs = parseRetryAfterMs(transcriptRes.headers.get('retry-after'));
        await sleep(waitMs);
        transcriptRes = await fetch(reqSpec.url, { headers: reqSpec.headers });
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
          const pollRes = await fetch(jobReq.url, { headers: jobReq.headers });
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
        continue;
      } else if (!transcriptRes.ok) {
        console.error('youtube-pipeline:transcript_failed', transcriptRes.status, candidate.videoId);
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
    });

    const difficulty = validatedData.difficultyVerification;
    const contentHash = await sha256Hex(
      `clip:${chosenCandidate.videoId}:${sliced.startSec}:${sliced.endSec}:${difficulty.verifiedCefr}`,
    );
    const cacheHash = await sha256Hex(
      `lq:${chosenCandidate.videoId}:${sliced.startSec}:${sliced.endSec}:${difficulty.verifiedCefr}:${targetCefr}`,
    );

    // Do NOT pass generated column `duration_sec` on insert/upsert.
    const { data: clipRow, error: clipError } = await admin
      .from('listening_clips')
      .upsert(
        {
          channel_id: chosenCandidate.channelUuid,
          youtube_video_id: chosenCandidate.videoId,
          title: chosenCandidate.title,
          speaker_label: chosenCandidate.speakerLabel,
          accent_region: chosenCandidate.accentRegion,
          start_sec: sliced.startSec,
          end_sec: sliced.endSec,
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
          verified_cefr: difficulty.verifiedCefr,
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

    if (chosenCandidate.channelUuid) {
      const { error: touchErr } = await admin
        .from('youtube_channels')
        .update({ last_fetched_at: new Date().toISOString() })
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
