import { createServiceWriteClient } from '../_shared/admin.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import { TtsRequestSchema } from '../_shared/schemas.ts';

const MAX_TTS_AUDIO_BYTES = 10 * 1024 * 1024;

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

    const rawBody = await readJsonWithLimit(req, 16_000);
    const parsed = TtsRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HttpError(400, 'invalid_request', 'TTS request failed validation.');
    }

    const normalizedText = parsed.data.text.trim().toLowerCase().replace(/\s+/g, ' ');
    const voice = parsed.data.voice;
    const cacheHash = await sha256Hex(`tts:${voice}:${normalizedText}`);
    const storagePath = `${cacheHash}.mp3`;

    const admin = createServiceWriteClient();

    // Cache-first check against shared tts_audio_cache + tts-cache bucket.
    const { data: existingCache } = await admin
      .from('tts_audio_cache')
      .select('storage_path, duration_ms')
      .eq('cache_hash', cacheHash)
      .maybeSingle();

    if (existingCache?.storage_path) {
      const { data: signed } = await admin.storage
        .from('tts-cache')
        .createSignedUrl(existingCache.storage_path as string, 3600);
      if (signed?.signedUrl) {
        return jsonResponse(
          {
            cacheHash,
            storagePath: existingCache.storage_path,
            audioUrl: signed.signedUrl,
            cache_hit: true,
            durationMs: Number(existingCache.duration_ms ?? 0),
          },
          200,
          corsHeaders,
        );
      }
    }

    const ttsKey = Deno.env.get('TTS_API_KEY');
    if (!ttsKey) {
      throw new HttpError(503, 'service_unavailable', 'TTS provider is not configured.');
    }

    const ttsUrl = Deno.env.get('TTS_API_URL') ?? 'https://api.openai.com/v1/audio/speech';
    const ttsModel = Deno.env.get('TTS_MODEL') ?? 'tts-1';

    const upstream = await fetch(ttsUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: {
        Authorization: `Bearer ${ttsKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ttsModel,
        voice,
        input: parsed.data.text.trim(),
        response_format: 'mp3',
      }),
    });

    if (!upstream.ok) {
      throw new HttpError(502, 'upstream_tts_error', 'TTS provider failed.');
    }

    const audioBytes = new Uint8Array(await upstream.arrayBuffer());
    if (audioBytes.byteLength === 0 || audioBytes.byteLength > MAX_TTS_AUDIO_BYTES) {
      throw new HttpError(502, 'upstream_tts_error', 'Synthesized audio exceeded allowed size bounds.');
    }
    const { error: uploadError } = await admin.storage
      .from('tts-cache')
      .upload(storagePath, audioBytes, {
        contentType: 'audio/mpeg',
        upsert: true,
      });
    if (uploadError) {
      throw new HttpError(502, 'storage_write_failed', 'Failed to cache synthesized audio.');
    }

    const wordCount = normalizedText.split(/\s+/).filter(Boolean).length;
    const durationMs = Math.max(1200, Math.round((wordCount / 150) * 60_000));

    await admin.from('tts_audio_cache').upsert(
      {
        cache_hash: cacheHash,
        normalized_text: normalizedText,
        voice_id: voice,
        storage_path: storagePath,
        duration_ms: durationMs,
      },
      { onConflict: 'cache_hash' },
    );

    const { data: signed, error: signError } = await admin.storage
      .from('tts-cache')
      .createSignedUrl(storagePath, 3600);
    if (signError || !signed?.signedUrl) {
      throw new HttpError(502, 'signed_url_failed', 'Failed to create audio playback URL.');
    }

    return jsonResponse(
      {
        cacheHash,
        storagePath,
        audioUrl: signed.signedUrl,
        cache_hit: false,
        durationMs,
      },
      200,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
