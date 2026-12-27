import { getCorsHeaders } from '../_shared/models.ts';

// Edge Function stub: generates & caches TTS rewrite audio under tts-cache/{cacheHash}.mp3
// so repeated shadowing replays incur zero extra synthesis cost.
Deno.serve(async (req: Request) => {
  const headers = getCorsHeaders();
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers });
  }

  const ttsKey = Deno.env.get('TTS_API_KEY');
  if (!ttsKey) {
    return new Response(JSON.stringify({ error: 'TTS_API_KEY secret not configured' }), {
      status: 503,
      headers,
    });
  }

  return new Response(
    JSON.stringify({
      error: 'Connect preferred neural TTS provider using TTS_API_KEY',
    }),
    { status: 501, headers },
  );
});
