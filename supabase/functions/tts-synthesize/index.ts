import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse } from '../_shared/http.ts';

// Edge Function stub: generates & caches TTS rewrite audio under tts-cache/{cacheHash}.mp3
// so repeated shadowing replays incur zero extra synthesis cost.
Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    await requireAuthenticatedUser(req);

    const ttsKey = Deno.env.get('TTS_API_KEY');
    if (!ttsKey) {
      throw new HttpError(503, 'service_unavailable', 'TTS provider secret not configured.');
    }

    return jsonResponse(
      { error: 'not_implemented', message: 'Connect preferred neural TTS provider using TTS_API_KEY.' },
      501,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
