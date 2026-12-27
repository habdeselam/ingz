import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import { resolveModelName } from '../_shared/models.ts';
import { applyStrictServerGuardrails, buildStrictExaminerPrompt } from '../_shared/rubrics.ts';
import {
  buildSchemaPromptAppendix,
  GradeAttemptRequestSchema,
  resolveServerTier,
  validateGradeOutput,
} from '../_shared/schemas.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const corsHeaders = buildCorsHeaders(req);
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  try {
    await requireAuthenticatedUser(req);

    const rawBody = await readJsonWithLimit(req, 64_000);
    const parsedRequest = GradeAttemptRequestSchema.safeParse(rawBody);
    if (!parsedRequest.success) {
      throw new HttpError(400, 'invalid_request', 'Request body failed schema validation.');
    }

    const { task, sessionType, systemPrompt, userPrompt } = parsedRequest.data;
    // Server-side model routing — never accepts a client-supplied model name.
    const tier = resolveServerTier(task, sessionType);
    const model = resolveModelName(tier);

    const apiKey = Deno.env.get('LLM_API_KEY');
    if (!apiKey) {
      throw new HttpError(503, 'service_unavailable', 'LLM provider is not configured.');
    }

    const llmBaseUrl = (Deno.env.get('LLM_BASE_URL') ?? 'https://api.openai.com/v1').replace(
      /\/+$/,
      '',
    );
    const examinerPrompt = buildStrictExaminerPrompt(task);
    const schemaSystemPrompt = [examinerPrompt, systemPrompt, buildSchemaPromptAppendix(task)]
      .filter((part) => part.trim().length > 0)
      .join('\n\n');

    for (let attempt = 0; attempt < 2; attempt += 1) {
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
            {
              role: 'system',
              content:
                attempt === 0
                  ? schemaSystemPrompt
                  : `${schemaSystemPrompt} Previous output failed JSON schema validation. Emit strict valid JSON only.`,
            },
            { role: 'user', content: userPrompt },
          ],
        }),
      });

      if (!upstream.ok) {
        throw new HttpError(502, 'upstream_llm_error', 'Grading provider failed.');
      }

      const data = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content ?? '';
      const validated = validateGradeOutput(task, content);
      if (validated.ok) {
        const calibratedJson = applyStrictServerGuardrails(
          task,
          validated.normalizedJson,
          userPrompt,
        );
        return jsonResponse(
          { content: calibratedJson, modelUsed: model, tier },
          200,
          corsHeaders,
        );
      }
    }

    throw new HttpError(502, 'invalid_llm_output', 'Grading provider returned invalid JSON schema.');
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
