import { getClientEnv } from '../../config/env';
import { SEEDED_YOUTUBE_SOURCES } from '../../data/seededYouTubeClips';
import { YouTubeVideoIdSchema } from '../../domain/schemas';
import type {
  CefrLevel,
  ListeningClip,
  ListeningQuestion,
  TranscriptSegment,
} from '../../domain/types';
import { getSupabaseClient } from '../../lib/supabase';

export interface YouTubeCandidate {
  youtubeVideoId: string;
  title: string;
  speakerLabel: string;
  accentRegion: string;
  topicTags: string[];
  cefrHint: CefrLevel;
}

export interface LiveClipIngestParams {
  interest?: string;
  targetCefr?: CefrLevel;
  videoId?: string;
}

export interface LiveClipIngestResult {
  clip: ListeningClip;
  questionSet: ListeningQuestion;
}

export interface TranscriptProvider {
  readonly source: 'youtube_transcript_api' | 'third_party_api' | 'seeded_mock';
  fetchTranscript(videoId: string): Promise<TranscriptSegment[]>;
  ingestLiveClip?(params: LiveClipIngestParams): Promise<LiveClipIngestResult>;
}

/**
 * Local/MVP provider descriptor that invokes our backend bridge wrapping
 * Python `youtube-transcript-api` (no restricted YouTube Data API caption downloads).
 */
export class LocalYoutubeTranscriptApiProvider implements TranscriptProvider {
  public readonly source = 'youtube_transcript_api' as const;
  private readonly bridgeUrl: string;

  constructor(bridgeUrl = '/api/local-transcript') {
    this.bridgeUrl = bridgeUrl;
  }

  public async fetchTranscript(videoId: string): Promise<TranscriptSegment[]> {
    YouTubeVideoIdSchema.parse(videoId);
    const res = await fetch(`${this.bridgeUrl}?videoId=${encodeURIComponent(videoId)}`);
    if (!res.ok) {
      throw new Error(`Local youtube-transcript-api bridge failed (HTTP ${res.status})`);
    }
    const payload = (await res.json()) as { segments: TranscriptSegment[] };
    return payload.segments;
  }

  public async ingestLiveClip(params: LiveClipIngestParams): Promise<LiveClipIngestResult> {
    if (params.videoId) {
      YouTubeVideoIdSchema.parse(params.videoId);
    }
    const env = getClientEnv();
    const supabase = getSupabaseClient();
    if (!supabase || !env.edgeFunctionBaseUrl) {
      throw new Error('Production transcript Edge Function is not configured.');
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Authentication required for live clip ingestion.');

    const res = await fetch(`${env.edgeFunctionBaseUrl}/youtube-pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        interest: params.interest,
        target_cefr: params.targetCefr,
        video_id: params.videoId,
      }),
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errBody = (await res.json()) as { error?: string; message?: string };
        detail = errBody.message ?? errBody.error ?? '';
      } catch {
        // Ignore non-JSON error body.
      }
      throw new Error(
        detail
          ? `YouTube pipeline failed (HTTP ${res.status}): ${detail}`
          : `YouTube pipeline failed (HTTP ${res.status})`,
      );
    }
    const payload = (await res.json()) as {
      clip?: ListeningClip;
      questionSet?: ListeningQuestion;
    };
    if (!payload.clip || !payload.questionSet) {
      throw new Error('YouTube pipeline response missing clip or questionSet.');
    }
    return {
      clip: payload.clip,
      questionSet: payload.questionSet,
    };
  }
}

/**
 * Pluggable production third-party transcript API provider routed via
 * Supabase Edge Function `youtube-pipeline` so TRANSCRIPT_API_KEY stays server-only.
 */
export class ThirdPartyTranscriptApiProvider implements TranscriptProvider {
  public readonly source = 'third_party_api' as const;

  public async fetchTranscript(videoId: string): Promise<TranscriptSegment[]> {
    YouTubeVideoIdSchema.parse(videoId);
    const env = getClientEnv();
    const supabase = getSupabaseClient();
    if (!supabase || !env.edgeFunctionBaseUrl) {
      throw new Error('Production transcript Edge Function is not configured.');
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Authentication required for transcript fetch.');

    const res = await fetch(`${env.edgeFunctionBaseUrl}/youtube-pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ video_id: videoId }),
    });
    if (!res.ok) {
      throw new Error(`Third-party transcript API failed (HTTP ${res.status})`);
    }
    const payload = (await res.json()) as { segments: TranscriptSegment[] };
    return payload.segments;
  }

  public async ingestLiveClip(params: LiveClipIngestParams): Promise<LiveClipIngestResult> {
    if (params.videoId) {
      YouTubeVideoIdSchema.parse(params.videoId);
    }
    const env = getClientEnv();
    const supabase = getSupabaseClient();
    if (!supabase || !env.edgeFunctionBaseUrl) {
      throw new Error('Production transcript Edge Function is not configured.');
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Authentication required for live clip ingestion.');

    const res = await fetch(`${env.edgeFunctionBaseUrl}/youtube-pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        interest: params.interest,
        target_cefr: params.targetCefr,
        video_id: params.videoId,
      }),
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errBody = (await res.json()) as { error?: string; message?: string };
        detail = errBody.message ?? errBody.error ?? '';
      } catch {
        // Ignore non-JSON error body.
      }
      throw new Error(
        detail
          ? `YouTube pipeline failed (HTTP ${res.status}): ${detail}`
          : `YouTube pipeline failed (HTTP ${res.status})`,
      );
    }
    const payload = (await res.json()) as {
      clip?: ListeningClip;
      questionSet?: ListeningQuestion;
    };
    if (!payload.clip || !payload.questionSet) {
      throw new Error('YouTube pipeline response missing clip or questionSet.');
    }
    return {
      clip: payload.clip,
      questionSet: payload.questionSet,
    };
  }
}

/**
 * Offline-first mock provider backed by realistic seeded human speech transcripts.
 */
export class MockYouTubeTranscriptProvider implements TranscriptProvider {
  public readonly source = 'seeded_mock' as const;

  public async fetchTranscript(videoId: string): Promise<TranscriptSegment[]> {
    YouTubeVideoIdSchema.parse(videoId);
    const match = SEEDED_YOUTUBE_SOURCES.find((src) => src.youtubeVideoId === videoId);
    if (!match) {
      throw new Error(`No seeded transcript found for video ${videoId}`);
    }
    return match.segments.map((seg) => ({ ...seg }));
  }

  public getSeededCandidates(): YouTubeCandidate[] {
    return SEEDED_YOUTUBE_SOURCES.map((src) => ({
      youtubeVideoId: src.youtubeVideoId,
      title: src.title,
      speakerLabel: src.speakerLabel,
      accentRegion: src.accentRegion,
      topicTags: [...src.topicTags],
      cefrHint: src.cefrHint,
    }));
  }
}
