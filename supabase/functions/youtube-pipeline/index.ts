import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse } from '../_shared/http.ts';

// Edge Function stub: fetches curated YouTube video metadata via YOUTUBE_API_KEY
// and public transcripts via pluggable TRANSCRIPT_API_KEY (third-party provider).
// Restricted YouTube owner-only caption download endpoints are strictly never used.
Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    await requireAuthenticatedUser(req);

    const transcriptKey = Deno.env.get('TRANSCRIPT_API_KEY');
    const youtubeKey = Deno.env.get('YOUTUBE_API_KEY');
    if (!transcriptKey && !youtubeKey) {
      throw new HttpError(
        503,
        'service_unavailable',
        'TRANSCRIPT_API_KEY / YOUTUBE_API_KEY secrets not configured.',
      );
    }

    return jsonResponse(
      {
        error: 'not_implemented',
        message:
          'Connect pluggable third-party transcript API and YouTube search/videos metadata endpoint.',
      },
      501,
      corsHeaders,
    );
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
