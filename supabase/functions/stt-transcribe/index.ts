import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse } from '../_shared/http.ts';

// Edge Function stub: forwards learner audio to Whisper/Deepgram preserving filler words
// and word-level timestamps so pause events (>= 700ms) can be extracted accurately.
Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    await requireAuthenticatedUser(req);

    const sttKey = Deno.env.get('STT_API_KEY');
    if (!sttKey) {
      throw new HttpError(503, 'service_unavailable', 'STT provider secret not configured.');
    }

    return jsonResponse(
      { error: 'not_implemented', message: 'Connect preferred Whisper/Deepgram provider using STT_API_KEY.' },
      501,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
