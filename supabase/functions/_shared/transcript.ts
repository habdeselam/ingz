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
