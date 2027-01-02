import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { normalizeEmbeddingTo384 } from '../_shared/embedding.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import { EmbedRequestSchema, EmbedResponseSchema } from '../_shared/schemas.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    await requireAuthenticatedUser(req);

    const rawBody = await readJsonWithLimit(req, 32_000);
    const parsed = EmbedRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HttpError(400, 'invalid_request', 'Embedding request failed validation.');
    }

    const apiKey = Deno.env.get('EMBEDDING_API_KEY') ?? Deno.env.get('LLM_API_KEY');
    if (!apiKey) {
      throw new HttpError(503, 'service_unavailable', 'Embedding provider is not configured.');
    }

    const apiUrl =
      Deno.env.get('EMBEDDING_API_URL') ?? 'https://api.openai.com/v1/embeddings';
    const model = Deno.env.get('EMBEDDING_MODEL') ?? 'text-embedding-3-small';

    const isGeminiCompat = apiUrl.includes('generativelanguage.googleapis.com');
    const requestBody: Record<string, unknown> = {
      model,
      input: parsed.data.text,
    };
    if (!isGeminiCompat) {
      requestBody.dimensions = 384;
    }

    const upstream = await fetch(apiUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!upstream.ok) {
      throw new HttpError(502, 'upstream_embedding_error', 'Embedding provider failed.');
    }

    const payload = (await upstream.json()) as {
      data?: Array<{ embedding?: unknown }>;
    };
    const normalized = normalizeEmbeddingTo384(payload.data?.[0]?.embedding);
    const validated = EmbedResponseSchema.safeParse({ embedding: normalized });
    if (!validated.success) {
      throw new HttpError(
        502,
        'invalid_embedding_dimension',
        'Embedding provider returned an invalid vector dimension.',
      );
    }

    return jsonResponse(validated.data, 200, corsHeaders);
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
