import { getClientEnv } from '../../config/env';
import { normalizeForHash, sha256Hex } from '../../lib/hash';
import { mockDb } from '../../lib/mockDb';
import { getSupabaseClient } from '../../lib/supabase';
import { AdapterError } from '../../repositories/errors';

export interface TTSSynthesisResult {
  cacheHash: string;
  voiceId: string;
  normalizedText: string;
  audioUrl: string | null;
  mode: 'audio_url' | 'web_speech' | 'mock_only';
  fromCache: boolean;
  durationMs: number;
}

export interface TTSAdapter {
  synthesize(text: string, voiceId?: string): Promise<TTSSynthesisResult>;
}

export async function buildTtsCacheHash(text: string, voiceId: string): Promise<string> {
  return sha256Hex(`tts:${voiceId}:${normalizeForHash(text)}`);
}

/**
 * Estimates speaking duration for UI progress indicator when offline.
 */
function estimateSpeechDurationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1200, Math.round((words / 150) * 60_000));
}

/**
 * Mock TTS adapter implementing normalized SHA-256 content-hash caching in mockDb.
 * Re-synthesizing identical rewrite text returns fromCache = true without calling synthesis.
 */
export class MockTTSAdapter implements TTSAdapter {
  public synthesisCalls = 0;

  public async synthesize(
    text: string,
    voiceId = 'en-US-editorial-neutral',
  ): Promise<TTSSynthesisResult> {
    const normalizedText = normalizeForHash(text);
    const cacheHash = await buildTtsCacheHash(normalizedText, voiceId);
    const cached = mockDb.getTtsCache(cacheHash);
    if (cached) {
      return {
        cacheHash,
        voiceId: cached.voiceId,
        normalizedText: cached.normalizedText,
        audioUrl: null,
        mode:
          typeof window !== 'undefined' && 'speechSynthesis' in window ? 'web_speech' : 'mock_only',
        fromCache: true,
        durationMs: cached.durationMs,
      };
    }

    this.synthesisCalls += 1;
    const durationMs = estimateSpeechDurationMs(normalizedText);
    mockDb.saveTtsCache({
      cacheHash,
      normalizedText,
      voiceId,
      storagePath: `tts-cache/${cacheHash}.mp3`,
      durationMs,
      createdAt: new Date().toISOString(),
    });

    return {
      cacheHash,
      voiceId,
      normalizedText,
      audioUrl: null,
      mode:
        typeof window !== 'undefined' && 'speechSynthesis' in window ? 'web_speech' : 'mock_only',
      fromCache: false,
      durationMs,
    };
  }
}

/**
 * Web Speech API fallback adapter for instant client-side shadowing playback.
 */
export class WebSpeechTTSAdapter implements TTSAdapter {
  private readonly cache = new MockTTSAdapter();

  public async synthesize(text: string, voiceId = 'web-speech-en'): Promise<TTSSynthesisResult> {
    const meta = await this.cache.synthesize(text, voiceId);
    return {
      ...meta,
      mode:
        typeof window !== 'undefined' && 'speechSynthesis' in window ? 'web_speech' : 'mock_only',
    };
  }
}

/**
 * Fail-closed production cached adapter backed by Supabase Storage `tts-cache`
 * and Edge Function `tts-synthesize`.
 */
export class CachedEdgeTTSAdapter implements TTSAdapter {
  public async synthesize(
    text: string,
    voiceId = 'en-US-editorial-neutral',
  ): Promise<TTSSynthesisResult> {
    const normalizedText = normalizeForHash(text);
    const cacheHash = await buildTtsCacheHash(normalizedText, voiceId);
    const env = getClientEnv();
    const supabase = getSupabaseClient();

    if (!supabase || !env.edgeFunctionBaseUrl) {
      throw new AdapterError('tts', 'Live TTS Edge Function is not configured.');
    }

    // Check shared cache first to minimize 2-year TTS API spend.
    const { data: cacheRow, error: cacheError } = await supabase
      .from('tts_audio_cache')
      .select('storage_path, duration_ms')
      .eq('cache_hash', cacheHash)
      .maybeSingle();

    if (cacheError) {
      throw new AdapterError('tts', `TTS cache lookup failed: ${cacheError.message}`, {
        cause: cacheError,
      });
    }

    if (cacheRow?.storage_path) {
      const { data: signed } = await supabase.storage
        .from('tts-cache')
        .createSignedUrl(cacheRow.storage_path as string, 3600);
      if (signed?.signedUrl) {
        return {
          cacheHash,
          voiceId,
          normalizedText,
          audioUrl: signed.signedUrl,
          mode: 'audio_url',
          fromCache: true,
          durationMs: (cacheRow.duration_ms as number | null) ?? estimateSpeechDurationMs(text),
        };
      }
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      throw new AdapterError('tts', 'Authenticated session required for TTS synthesis.');
    }

    const res = await fetch(`${env.edgeFunctionBaseUrl}/tts-synthesize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: normalizedText, voice: voiceId }),
    });

    if (!res.ok) {
      if (res.status === 503 && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        return {
          cacheHash,
          voiceId,
          normalizedText,
          audioUrl: null,
          mode: 'web_speech',
          fromCache: false,
          durationMs: estimateSpeechDurationMs(text),
        };
      }
      throw new AdapterError('tts', `TTS Edge Function failed with HTTP ${res.status}`);
    }

    const payload = (await res.json()) as {
      audioUrl: string;
      cache_hit?: boolean;
      fromCache?: boolean;
      durationMs?: number;
    };
    return {
      cacheHash,
      voiceId,
      normalizedText,
      audioUrl: payload.audioUrl,
      mode: 'audio_url',
      fromCache: Boolean(payload.cache_hit ?? payload.fromCache),
      durationMs: payload.durationMs ?? estimateSpeechDurationMs(text),
    };
  }
}
