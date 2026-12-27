import { getCorsHeaders } from '../_shared/models.ts';

// Edge Function stub: fetches curated YouTube video metadata via YOUTUBE_API_KEY
// and public transcripts via pluggable TRANSCRIPT_API_KEY (third-party provider).
// Restricted YouTube owner-only caption download endpoints are strictly never used.
Deno.serve(async (req: Request) => {
  const headers = getCorsHeaders();
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers });
  }

  const transcriptKey = Deno.env.get('TRANSCRIPT_API_KEY');
  const youtubeKey = Deno.env.get('YOUTUBE_API_KEY');
  if (!transcriptKey && !youtubeKey) {
    return new Response(
      JSON.stringify({ error: 'TRANSCRIPT_API_KEY / YOUTUBE_API_KEY secrets not configured' }),
      { status: 503, headers },
    );
  }

  return new Response(
    JSON.stringify({
      error: 'Connect pluggable third-party transcript API and YouTube search/videos metadata endpoint',
    }),
    { status: 501, headers },
  );
});
