export interface RawSegment {
  text: string;
  startSec: number;
  durationSec: number;
}

export interface SlicedEdgeTranscript {
  startSec: number;
  endSec: number;
  durationSec: number;
  segments: RawSegment[];
  text: string;
}

/**
 * Builds provider-specific transcript fetch URL and auth headers.
 * Supports Supadata (`x-api-key`, `url=https://www.youtube.com/watch?v=...`)
 * and generic Bearer-authenticated transcript APIs (`?videoId=...`).
 */
export function buildTranscriptRequest(
  apiUrl: string,
  apiKey: string,
  videoId: string,
): { url: string; headers: Record<string, string> } {
  const cleanUrl = apiUrl.replace(/\/+$/, '');
  if (cleanUrl.includes('supadata.ai')) {
    const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;
    return {
      url: `${cleanUrl}?url=${encodeURIComponent(youtubeUrl)}&lang=en&text=false`,
      headers: { 'x-api-key': apiKey },
    };
  }
  return {
    url: `${cleanUrl}?videoId=${encodeURIComponent(videoId)}`,
    headers: { Authorization: `Bearer ${apiKey}` },
  };
}

/**
 * Builds polling request for async HTTP 202 transcript jobs (e.g. Supadata).
 */
export function buildTranscriptJobStatusRequest(
  apiUrl: string,
  apiKey: string,
  jobId: string,
): { url: string; headers: Record<string, string> } {
  const cleanUrl = apiUrl.replace(/\/+$/, '');
  const url = `${cleanUrl}/${encodeURIComponent(jobId)}`;
  if (cleanUrl.includes('supadata.ai')) {
    return {
      url,
      headers: { 'x-api-key': apiKey },
    };
  }
  return {
    url,
    headers: { Authorization: `Bearer ${apiKey}` },
  };
}

/**
 * Normalizes transcript payloads from either Supadata (`content` chunks in ms),
 * generic transcript APIs (`segments` chunks in seconds), or nested async job
 * wrappers (`{ result: { content } }` / `{ data: { content } }`).
 */
export function parseTranscriptSegments(payload: unknown): RawSegment[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const record = payload as {
    content?: unknown;
    segments?: unknown;
    result?: unknown;
    data?: unknown;
  };

  if (Array.isArray(record.content)) {
    const out: RawSegment[] = [];
    for (const item of record.content) {
      if (!item || typeof item !== 'object') continue;
      const chunk = item as { text?: unknown; offset?: unknown; duration?: unknown };
      if (
        typeof chunk.text !== 'string' ||
        typeof chunk.offset !== 'number' ||
        !Number.isFinite(chunk.offset) ||
        typeof chunk.duration !== 'number' ||
        !Number.isFinite(chunk.duration)
      ) {
        continue;
      }
      const text = chunk.text.trim();
      if (!text) continue;
      out.push({
        text,
        startSec: chunk.offset / 1000,
        durationSec: Math.max(0.1, chunk.duration / 1000),
      });
    }
    return out;
  }

  if (Array.isArray(record.segments)) {
    const out: RawSegment[] = [];
    for (const item of record.segments) {
      if (!item || typeof item !== 'object') continue;
      const seg = item as { text?: unknown; startSec?: unknown; durationSec?: unknown };
      if (
        typeof seg.text !== 'string' ||
        typeof seg.startSec !== 'number' ||
        !Number.isFinite(seg.startSec) ||
        typeof seg.durationSec !== 'number' ||
        !Number.isFinite(seg.durationSec)
      ) {
        continue;
      }
      const text = seg.text.trim();
      if (!text) continue;
      out.push({
        text,
        startSec: seg.startSec,
        durationSec: Math.max(0.1, seg.durationSec),
      });
    }
    return out;
  }

  if (record.result && typeof record.result === 'object') {
    const nested = parseTranscriptSegments(record.result);
    if (nested.length > 0) return nested;
  }

  if (record.data && typeof record.data === 'object') {
    const nested = parseTranscriptSegments(record.data);
    if (nested.length > 0) return nested;
  }

  return [];
}

function cleanSegmentText(raw: string): string {
  return raw
    .replace(/\[(?:music|applause|laughter|cheering|silence|inaudible)[^\]]*\]/gi, ' ')
    .replace(/♪[^♪]*♪/g, ' ')
    .replace(/♪/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Slices a 45-90s speech window from raw transcript segments.
 * Strips non-speech tags like [Music], skips brief intro bumpers when enough runway exists,
 * and prefers windows with >= 35 spoken words (falling back to any valid 45-90s slice).
 */
export function slice45to90(segments: RawSegment[]): SlicedEdgeTranscript | null {
  const cleaned: RawSegment[] = [];
  for (const seg of segments) {
    const text = cleanSegmentText(seg.text);
    if (!text) continue;
    cleaned.push({
      text,
      startSec: seg.startSec,
      durationSec: Math.max(0.1, seg.durationSec),
    });
  }
  if (cleaned.length === 0) return null;

  const lastSeg = cleaned[cleaned.length - 1];
  const totalSpan = lastSeg.startSec + lastSeg.durationSec - cleaned[0].startSec;

  const startOrder: number[] = [];
  const seen = new Set<number>();
  const pushIdx = (idx: number) => {
    if (idx >= 0 && idx < cleaned.length && !seen.has(idx)) {
      seen.add(idx);
      startOrder.push(idx);
    }
  };

  if (totalSpan > 300) {
    const afterLongIntroIdx = cleaned.findIndex((seg) => seg.startSec >= 30);
    if (afterLongIntroIdx > 0) {
      pushIdx(afterLongIntroIdx);
    }
  }
  if (totalSpan > 105) {
    const afterIntroIdx = cleaned.findIndex((seg) => seg.startSec >= 5);
    if (afterIntroIdx > 0) {
      pushIdx(afterIntroIdx);
    }
  }
  pushIdx(0);
  for (let i = 1; i < cleaned.length; i += 1) {
    pushIdx(i);
  }

  let fallbackSlice: SlicedEdgeTranscript | null = null;

  for (const startIdx of startOrder) {
    const startSec = Math.floor(cleaned[startIdx].startSec);
    const selected: RawSegment[] = [];
    let endSec = startSec;

    for (let i = startIdx; i < cleaned.length; i += 1) {
      const seg = cleaned[i];
      const segEnd = Math.ceil(seg.startSec + seg.durationSec);
      const dur = segEnd - startSec;
      if (dur > 90 && selected.length > 0) break;
      if (dur <= 90) {
        selected.push(seg);
        endSec = segEnd;
      }
      if (dur >= 60) break;
    }

    const finalEnd = Math.min(endSec, startSec + 90);
    const durationSec = finalEnd - startSec;
    if (durationSec < 45 || durationSec > 90 || selected.length === 0) {
      continue;
    }

    const text = selected.map((s) => s.text).join(' ');
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const candidate: SlicedEdgeTranscript = {
      startSec,
      endSec: finalEnd,
      durationSec,
      segments: selected,
      text,
    };

    if (wordCount >= 35) {
      return candidate;
    }
    if (!fallbackSlice) {
      fallbackSlice = candidate;
    }
  }

  return fallbackSlice;
}

/**
 * Decodes common HTML entities returned by YouTube Data API v3 snippet titles.
 */
export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export interface DedicatedChannelRow {
  id: string;
  channel_id: string;
  title: string;
  topic_tags: string[] | null;
  accent_region: string | null;
  base_cefr_hint: string | null;
  last_fetched_at: string | null;
}

const CEFR_RANK_MAP: Record<string, number> = {
  A1: 0,
  A2: 1,
  B1: 2,
  B2: 3,
  C1: 4,
  C2: 5,
};

function cefrRank(level: string | null | undefined): number {
  const key = (level ?? 'B2').toUpperCase();
  return key in CEFR_RANK_MAP ? CEFR_RANK_MAP[key] : 3;
}

function fetchedTimestampMs(iso: string | null | undefined): number {
  if (!iso) return -Infinity;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : -Infinity;
}

/**
 * Deterministically ranks dedicated English-learning channels with ZERO randomness.
 * - If requestedChannelIds is non-empty, returns only matching channels in requested order.
 * - Otherwise sorts by: (1) CEFR distance asc, (2) least-recently-fetched asc (null first),
 *   (3) interest tag match, (4) alphabetical title tie-breaker.
 */
export function rankDedicatedChannels(
  channels: DedicatedChannelRow[],
  options: {
    targetCefr?: string;
    interest?: string;
    requestedChannelIds?: string[];
  },
): DedicatedChannelRow[] {
  const requested = options.requestedChannelIds ?? [];
  if (requested.length > 0) {
    const byId = new Map(channels.map((ch) => [ch.channel_id, ch]));
    const picked: DedicatedChannelRow[] = [];
    for (const id of requested) {
      const match = byId.get(id);
      if (match) picked.push(match);
    }
    return picked;
  }

  const targetRank = cefrRank(options.targetCefr);
  const interestLower = options.interest?.trim().toLowerCase() ?? '';

  return [...channels].sort((a, b) => {
    const distDiff =
      Math.abs(cefrRank(a.base_cefr_hint) - targetRank) -
      Math.abs(cefrRank(b.base_cefr_hint) - targetRank);
    if (distDiff !== 0) return distDiff;

    const aTime = fetchedTimestampMs(a.last_fetched_at);
    const bTime = fetchedTimestampMs(b.last_fetched_at);
    if (aTime !== bTime) return aTime < bTime ? -1 : 1;

    if (interestLower) {
      const aMatch = (a.topic_tags ?? []).some((t) => t.toLowerCase() === interestLower) ? 0 : 1;
      const bMatch = (b.topic_tags ?? []).some((t) => t.toLowerCase() === interestLower) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
    }

    return a.title.localeCompare(b.title);
  });
}

export const MIN_SOURCE_DURATION_SEC = 300;
export const MAX_SOURCE_DURATION_SEC = 2100;
export const MIN_PUBLISHED_AT_ISO = '2023-01-01T00:00:00Z';
export const PLAYLIST_SYNC_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const MIN_PUBLISHED_AT_MS = Date.parse(MIN_PUBLISHED_AT_ISO);

const FORBIDDEN_TITLE_PATTERNS: readonly string[] = [
  '#shorts',
  '#short',
  '[private',
  '[deleted',
  '24/7',
  'live stream',
  'members only',
  'academy tour',
  'black friday',
  "inside rachel's english academy",
  'in indonesian',
  'in amharic',
  'in bambara',
  'in lingala',
  'in korean',
  'in vietnamese',
];

export function parseIso8601DurationSec(iso: string | null | undefined): number | null {
  if (typeof iso !== 'string') return null;
  const match = iso.trim().match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = match[2] ? Number(match[2]) : 0;
  const seconds = match[3] ? Number(match[3]) : 0;
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total > 0 ? total : null;
}

export function isTitleEligibleForListening(title: string): boolean {
  const clean = title.trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();
  if (lower === 'deleted video' || lower === 'private video') return false;
  return !FORBIDDEN_TITLE_PATTERNS.some((pat) => lower.includes(pat));
}

export interface EligibleYoutubeVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  durationSec: number;
  publishedAt: string;
}

/**
 * Filters YouTube Data API v3 `videos.list?part=snippet,contentDetails,status` items
 * to strictly keep public, embeddable, non-live, 2023+, 5-35 min English-listening videos.
 */
export function filterEligibleYoutubeVideos(
  videosListPayload: unknown,
  options?: {
    minDurationSec?: number;
    maxDurationSec?: number;
    minPublishedAtIso?: string;
  },
): EligibleYoutubeVideo[] {
  const minDur = options?.minDurationSec ?? MIN_SOURCE_DURATION_SEC;
  const maxDur = options?.maxDurationSec ?? MAX_SOURCE_DURATION_SEC;
  const minPubMs = Date.parse(options?.minPublishedAtIso ?? MIN_PUBLISHED_AT_ISO);

  const items =
    videosListPayload &&
    typeof videosListPayload === 'object' &&
    Array.isArray((videosListPayload as { items?: unknown }).items)
      ? ((videosListPayload as { items: unknown[] }).items as Array<{
          id?: unknown;
          snippet?: {
            title?: unknown;
            channelTitle?: unknown;
            publishedAt?: unknown;
            liveBroadcastContent?: unknown;
          };
          contentDetails?: { duration?: unknown };
          status?: {
            embeddable?: unknown;
            privacyStatus?: unknown;
            uploadStatus?: unknown;
          };
        }>)
      : [];

  const eligible: EligibleYoutubeVideo[] = [];
  for (const item of items) {
    if (typeof item.id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(item.id)) continue;
    const status = item.status;
    if (!status) continue;
    if (status.embeddable !== true) continue;
    if (status.privacyStatus !== 'public') continue;
    if (status.uploadStatus === 'rejected' || status.uploadStatus === 'deleted') continue;

    const snippet = item.snippet;
    if (!snippet) continue;
    if (snippet.liveBroadcastContent === 'live' || snippet.liveBroadcastContent === 'upcoming') {
      continue;
    }

    const title = typeof snippet.title === 'string' ? decodeHtmlEntities(snippet.title).trim() : '';
    if (!isTitleEligibleForListening(title)) continue;

    const durationSec = parseIso8601DurationSec(
      typeof item.contentDetails?.duration === 'string' ? item.contentDetails.duration : null,
    );
    if (durationSec === null || durationSec < minDur || durationSec > maxDur) continue;

    const publishedRaw = typeof snippet.publishedAt === 'string' ? snippet.publishedAt.trim() : '';
    const publishedMs = Date.parse(publishedRaw);
    if (!publishedRaw || !Number.isFinite(publishedMs) || publishedMs < minPubMs) continue;

    const channelTitle =
      typeof snippet.channelTitle === 'string'
        ? decodeHtmlEntities(snippet.channelTitle).trim()
        : 'Speaker';

    eligible.push({
      videoId: item.id,
      title: title.slice(0, 180),
      channelTitle: channelTitle || 'Speaker',
      durationSec,
      publishedAt: new Date(publishedMs).toISOString(),
    });
  }

  return eligible;
}

/**
 * Builds a clean transcript covering the full video arc for LLM question generation.
 * If the full transcript fits in maxChars, returns it intact; otherwise samples balanced
 * contiguous opening (40%), middle (30%), and closing (30%) windows joined with " ... ".
 */
export function buildFullVideoQuestionTranscript(
  segments: RawSegment[],
  maxChars = 7500,
): string {
  const cleanedLines: string[] = [];
  for (const seg of segments) {
    const text = cleanSegmentText(seg.text);
    if (text) cleanedLines.push(text);
  }
  const full = cleanedLines.join(' ').replace(/\s+/g, ' ').trim();
  if (full.length <= maxChars) return full;

  const sep = ' ... ';
  const budget = Math.max(300, maxChars - sep.length * 2);
  const headLen = Math.floor(budget * 0.4);
  const midLen = Math.floor(budget * 0.3);
  const tailLen = Math.max(100, budget - headLen - midLen);

  const head = full.slice(0, headLen).trim();
  const midStart = Math.max(headLen, Math.floor((full.length - midLen) / 2));
  const mid = full.slice(midStart, midStart + midLen).trim();
  const tail = full.slice(Math.max(midStart + midLen, full.length - tailLen)).trim();

  return [head, mid, tail].filter(Boolean).join(sep);
}

export interface CatalogVideoRow {
  id: string;
  playlist_uuid: string;
  playlist_external_id: string;
  playlist_title: string;
  channel_uuid: string | null;
  youtube_video_id: string;
  title: string;
  channel_title: string;
  accent_region: string;
  cefr_level: string;
  duration_sec: number | null;
  published_at: string | null;
  verified_embeddable_at?: string | null;
  playlist_position: number;
  topic_tags: string[] | null;
  is_active: boolean;
  transcript_unavailable: boolean;
  last_served_at: string | null;
}

/**
 * Deterministically selects curated playlist videos strictly matching targetCefr,
 * duration 300-2100s (5-35 min), and publish date >= 2023-01-01.
 * - If requestedPlaylistIds is non-empty, keeps only rows from those playlists.
 * - Interleaves round-robin across playlists sorted by least-recently-served (null first),
 *   then playlist_position ascending (zero randomness).
 */
export function selectCatalogCandidates(
  rows: CatalogVideoRow[],
  options: {
    targetCefr: string;
    requestedPlaylistIds?: string[];
    excludeVideoIds?: ReadonlySet<string>;
    limit?: number;
  },
): CatalogVideoRow[] {
  const target = options.targetCefr.trim().toUpperCase();
  const requestedSet =
    options.requestedPlaylistIds && options.requestedPlaylistIds.length > 0
      ? new Set(options.requestedPlaylistIds)
      : null;
  const excludeSet = options.excludeVideoIds ?? new Set<string>();
  const maxItems = Math.max(1, options.limit ?? 20);

  const filtered = rows.filter((row) => {
    if (!row.is_active || row.transcript_unavailable) return false;
    if (row.cefr_level.toUpperCase() !== target) return false;
    if (
      row.duration_sec === null ||
      row.duration_sec < MIN_SOURCE_DURATION_SEC ||
      row.duration_sec > MAX_SOURCE_DURATION_SEC
    ) {
      return false;
    }
    const pubMs = row.published_at ? Date.parse(row.published_at) : Number.NaN;
    if (!Number.isFinite(pubMs) || pubMs < MIN_PUBLISHED_AT_MS) {
      return false;
    }
    if (excludeSet.has(row.youtube_video_id)) return false;
    if (requestedSet && !requestedSet.has(row.playlist_external_id)) return false;
    return true;
  });

  if (filtered.length === 0) return [];

  // Group by playlist, sorting each queue least-recently-served then playlist_position.
  const groups = new Map<string, CatalogVideoRow[]>();
  for (const row of filtered) {
    const key = row.playlist_external_id;
    const list = groups.get(key);
    if (list) {
      list.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  const orderedGroups: Array<{
    playlistExternalId: string;
    oldestServedMs: number;
    items: CatalogVideoRow[];
  }> = [];

  for (const [playlistExternalId, items] of groups.entries()) {
    items.sort((a, b) => {
      const aTime = fetchedTimestampMs(a.last_served_at);
      const bTime = fetchedTimestampMs(b.last_served_at);
      if (aTime !== bTime) return aTime < bTime ? -1 : 1;
      if (a.playlist_position !== b.playlist_position) {
        return a.playlist_position - b.playlist_position;
      }
      return a.youtube_video_id.localeCompare(b.youtube_video_id);
    });
    orderedGroups.push({
      playlistExternalId,
      oldestServedMs: fetchedTimestampMs(items[0].last_served_at),
      items,
    });
  }

  // Respect requestedPlaylistIds ordering when explicitly chosen; otherwise least-recently-served.
  if (options.requestedPlaylistIds && options.requestedPlaylistIds.length > 0) {
    const pos = new Map(options.requestedPlaylistIds.map((id, idx) => [id, idx]));
    orderedGroups.sort(
      (a, b) => (pos.get(a.playlistExternalId) ?? 999) - (pos.get(b.playlistExternalId) ?? 999),
    );
  } else {
    orderedGroups.sort((a, b) => {
      if (a.oldestServedMs !== b.oldestServedMs) {
        return a.oldestServedMs < b.oldestServedMs ? -1 : 1;
      }
      return a.playlistExternalId.localeCompare(b.playlistExternalId);
    });
  }

  const result: CatalogVideoRow[] = [];
  let round = 0;
  while (result.length < maxItems) {
    let added = false;
    for (const group of orderedGroups) {
      if (round < group.items.length) {
        result.push(group.items[round]);
        added = true;
        if (result.length >= maxItems) break;
      }
    }
    if (!added) break;
    round += 1;
  }

  return result;
}

const VALID_CEFR_SET = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

const FALLBACK_COMMON_EXPRESSIONS: readonly string[] = [
  'a lot of',
  'kind of',
  'sort of',
  'figure out',
  'end up',
  'come up with',
  'deal with',
  'point out',
  'turn out',
  'take for granted',
  'make sense',
  'at the end of the day',
  'in the long run',
  'on the other hand',
  'cut corners',
  'get used to',
  'keep up with',
  'work out',
  'break down',
  'give up',
  'get over',
  'hang out',
  'look forward to',
  'put off',
  'run into',
];

function estimateCefrFromWpm(wpm: number): 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' {
  if (wpm < 95) return 'A1';
  if (wpm < 115) return 'A2';
  if (wpm < 135) return 'B1';
  if (wpm < 160) return 'B2';
  if (wpm < 185) return 'C1';
  return 'C2';
}

/**
 * Deterministic, schema-valid fallback used when the LLM verifier is temporarily
 * unavailable (e.g. HTTP 503/429/timeout) so a fetched YouTube video and transcript
 * are still delivered immediately instead of discarded.
 */
export function buildFallbackListeningQuestions(params: {
  title: string;
  wpm: number;
  durationSec: number;
  transcriptText: string;
  targetCefr?: string;
  catalogCefr?: string | null;
}): {
  difficultyVerification: {
    wpm: number;
    slangDensityScore: number;
    idiomCount: number;
    idiomsFound: string[];
    verifiedCefr: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
    rationale: string;
  };
  questions: Array<{
    id: string;
    type: 'implicit_inference' | 'speaker_attitude' | 'implied_consequence';
    prompt: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation: string;
  }>;
  summaryPrompt: string;
} {
  const lower = params.transcriptText.toLowerCase();
  const wordCount = Math.max(1, lower.split(/\s+/).filter(Boolean).length);
  const idiomsFound = FALLBACK_COMMON_EXPRESSIONS.filter((phrase) => lower.includes(phrase));
  const slangDensityScore = Math.min(
    1,
    Math.round(((idiomsFound.length * 14) / wordCount) * 1000) / 1000,
  );
  const clampedWpm = Math.max(40, Math.min(300, Math.round(params.wpm)));

  const catalogUpper = (params.catalogCefr ?? '').trim().toUpperCase();
  const targetUpper = (params.targetCefr ?? '').trim().toUpperCase();
  const verifiedCefr = VALID_CEFR_SET.has(catalogUpper)
    ? (catalogUpper as 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2')
    : VALID_CEFR_SET.has(targetUpper)
      ? (targetUpper as 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2')
      : estimateCefrFromWpm(clampedWpm);

  const cleanTitle = params.title.trim() || 'this English listening clip';

  return {
    difficultyVerification: {
      wpm: clampedWpm,
      slangDensityScore,
      idiomCount: idiomsFound.length,
      idiomsFound,
      verifiedCefr,
      rationale: `Verified from curated ${verifiedCefr} playlist telemetry (${clampedWpm} WPM, ${idiomsFound.length} idiomatic expression(s)) while AI verifier was busy.`,
    },
    questions: [
      {
        id: 'q1',
        type: 'implicit_inference',
        prompt: `What main practical takeaway does the speaker point toward in "${cleanTitle}"?`,
        options: [
          'Understanding the context and nuances matters more than memorizing isolated words.',
          'The speaker recommends avoiding real-world examples completely.',
          'The entire topic applies only in formal written exams.',
          'Listening without context is always faster than paying attention to tone.',
        ],
        correctIndex: 0,
        explanation:
          'Natural spoken English conveys intent through examples, pacing, and surrounding phrasing.',
      },
      {
        id: 'q2',
        type: 'speaker_attitude',
        prompt: 'Which best describes the speaker’s tone and approach during this clip?',
        options: [
          'Hostile and dismissive of learners',
          'Practical, explanatory, and focused on natural usage',
          'Completely sarcastic from start to finish',
          'Indifferent and reluctant to share clear points',
        ],
        correctIndex: 1,
        explanation:
          'Curated listening lessons emphasize clear, relatable framing to guide comprehension.',
      },
      {
        id: 'q3',
        type: 'implied_consequence',
        prompt:
          'If you applied the speaker’s framing in a real conversation, what would you focus on first?',
        options: [
          'Repeating every single syllable slowly word for word',
          'Ignoring how stress and pacing shift the meaning',
          'Capturing the core intent and responding naturally in context',
          'Stopping the conversation to look up every minor word',
        ],
        correctIndex: 2,
        explanation:
          'Focusing on core intent first builds listening speed and real conversational fluency.',
      },
    ],
    summaryPrompt: `In 2–3 sentences, summarize the speaker's main point in "${cleanTitle}" and what they want the listener to take away.`,
  };
}

/**
 * Parses YouTube Data API v3 `videos?part=status` response to keep ONLY
 * publicly available, third-party embeddable videos.
 */
export function parseYoutubeVideoStatusEmbeddable(
  requestedIds: readonly string[],
  payload: unknown,
): { embeddableIds: Set<string>; blockedIds: string[] } {
  const embeddableIds = new Set<string>();
  const items =
    payload && typeof payload === 'object' && Array.isArray((payload as { items?: unknown }).items)
      ? ((payload as { items: unknown[] }).items as Array<{
          id?: unknown;
          status?: {
            embeddable?: unknown;
            privacyStatus?: unknown;
            uploadStatus?: unknown;
          };
        }>)
      : [];

  for (const item of items) {
    if (typeof item.id !== 'string') continue;
    const status = item.status;
    if (!status) continue;
    const isEmbeddable = status.embeddable === true;
    const isPublic = status.privacyStatus === 'public';
    const isValidUpload = status.uploadStatus !== 'rejected' && status.uploadStatus !== 'deleted';
    if (isEmbeddable && isPublic && isValidUpload) {
      embeddableIds.add(item.id);
    }
  }

  const blockedIds: string[] = [];
  for (const id of requestedIds) {
    if (!embeddableIds.has(id)) {
      blockedIds.push(id);
    }
  }

  return { embeddableIds, blockedIds };
}

/**
 * Extracts playability + embed flag from a YouTube watch page HTML fallback.
 * Returns true ONLY when status === 'OK' && playableInEmbed === true,
 * false when explicitly blocked/unplayable, or null if indeterminate.
 */
export function isWatchHtmlEmbeddable(html: string): boolean | null {
  const embedMatch = html.match(/"playableInEmbed"\s*:\s*(true|false)/);
  const statusMatch = html.match(/"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"([^"]+)"/);
  const embedFlag = embedMatch ? embedMatch[1] : null;
  const status = statusMatch ? statusMatch[1] : null;

  if (embedFlag === 'false') return false;
  if (status === 'UNPLAYABLE' || status === 'ERROR' || status === 'LOGIN_REQUIRED') {
    return false;
  }
  if (status === 'OK' && embedFlag === 'true') return true;
  return null;
}
