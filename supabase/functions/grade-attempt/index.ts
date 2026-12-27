import { getCorsHeaders, resolveModelName, type ServerModelTier } from '../_shared/models.ts';

interface GradeRequestBody {
  tier: ServerModelTier;
  task: 'placement' | 'attempt' | 'writing' | 'listening_questions';
  systemPrompt: string;
  userPrompt: string;
}

Deno.serve(async (req: Request) => {
  const headers = getCorsHeaders();
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers });
    }

    const body = (await req.json()) as GradeRequestBody;
    const model = resolveModelName(body.tier === 'EVAL_MODEL' ? 'EVAL_MODEL' : 'FAST_MODEL');
    const apiKey = Deno.env.get('LLM_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'LLM_API_KEY secret not configured' }), {
        status: 503,
        headers,
      });
    }

    const llmBaseUrl = Deno.env.get('LLM_BASE_URL') ?? 'https://api.openai.com/v1';
    const upstream = await fetch(`${llmBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: body.systemPrompt },
          { role: 'user', content: body.userPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      return new Response(JSON.stringify({ error: 'Upstream LLM request failed' }), {
        status: 502,
        headers,
      });
    }

    const data = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? '{}';
    return new Response(JSON.stringify({ content, modelUsed: model }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid grading request payload' }), {
      status: 400,
      headers,
    });
  }
});
