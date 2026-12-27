import { getCorsHeaders } from '../_shared/models.ts';

// Edge Function stub: forwards learner audio to Whisper/Deepgram preserving filler words
// and word-level timestamps so pause events (>= 700ms) can be extracted accurately.
Deno.serve(async (req: Request) => {
  const headers = getCorsHeaders();
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers });
  }

  const sttKey = Deno.env.get('STT_API_KEY');
  if (!sttKey) {
    return new Response(JSON.stringify({ error: 'STT_API_KEY secret not configured' }), {
      status: 503,
      headers,
    });
  }

  return new Response(
    JSON.stringify({
      error: 'Connect preferred Whisper/Deepgram provider using STT_API_KEY',
    }),
    { status: 501, headers },
  );
});
