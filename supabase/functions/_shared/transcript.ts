export interface RawSegment {
  text: string;
  startSec: number;
  durationSec: number;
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
 * Normalizes transcript payloads from either Supadata (`content` chunks in ms)
 * or generic transcript APIs (`segments` chunks in seconds).
 */
export function parseTranscriptSegments(payload: unknown): RawSegment[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const record = payload as {
    content?: unknown;
    segments?: unknown;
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

  return [];
}
