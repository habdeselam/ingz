import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleOptions } from '../_shared/cors.ts';
import { errorResponse, HttpError, jsonResponse, readJsonWithLimit } from '../_shared/http.ts';
import {
  buildChatCompletionsUrl,
  resolveFallbackModelName,
  resolveModelName,
  safeLlmErrorSummary,
} from '../_shared/models.ts';
import { applyStrictServerGuardrails, buildStrictExaminerPrompt } from '../_shared/rubrics.ts';
import {
  buildSchemaPromptAppendix,
  GradeAttemptRequestSchema,
  resolveServerTier,
  validateGradeOutput,
} from '../_shared/schemas.ts';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const TRANSIENT_LLM_STATUSES = new Set([429, 500, 502, 503, 504]);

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

    const { task, sessionType, userPrompt } = parsedRequest.data;
    // Server-side model routing — never accepts a client-supplied model name.
    const tier = resolveServerTier(task, sessionType);
    let activeModel = resolveModelName(tier);
    let usedFallbackModel = false;

    const apiKey = Deno.env.get('LLM_API_KEY');
    if (!apiKey) {
      throw new HttpError(503, 'service_unavailable', 'LLM provider is not configured.');
    }

    const chatUrl = buildChatCompletionsUrl();
    const examinerPrompt = buildStrictExaminerPrompt(task);
    const schemaSystemPrompt = [examinerPrompt, buildSchemaPromptAppendix(task)]
      .filter((part) => part.trim().length > 0)
      .join('\n\n');

    let attempt = 0;
    let transientRetries = 0;
    while (attempt < 2) {
      const upstream = await fetch(chatUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(25_000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: activeModel,
          temperature: task === 'speaking_prompt' ? 0.85 : 0.2,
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
        const errText = await upstream.text().catch(() => '');
        const summary = safeLlmErrorSummary(upstream.status, errText, chatUrl, activeModel);
        console.error(
          'grade-attempt:llm_failed',
          upstream.status,
          activeModel,
          summary.hostPath,
          summary.snippet,
        );
        const isTransient = TRANSIENT_LLM_STATUSES.has(upstream.status);
        if ((upstream.status === 404 || isTransient) && !usedFallbackModel) {
          const fallbackModel = resolveFallbackModelName(activeModel, tier);
          if (fallbackModel) {
            activeModel = fallbackModel;
            usedFallbackModel = true;
            continue;
          }
        }
        if (isTransient && transientRetries < 1) {
          transientRetries += 1;
          await sleep(1200);
          continue;
        }
        throw new HttpError(
          502,
          'upstream_llm_error',
          'Grading provider temporarily unavailable.',
        );
      }

      const data = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content ?? '';
      const validated = validateGradeOutput(task, content);
      if (validated.ok) {
        let calibratedJson = applyStrictServerGuardrails(
          task,
          validated.normalizedJson,
          userPrompt,
        );

        // 3-pass boundary averaging ONLY on EVAL_MODEL boundary scores (75-85 or 40-50)
        // to protect token budget while stabilizing high-stakes CEFR decisions.
        if (tier === 'EVAL_MODEL' && (task === 'attempt' || task === 'daily_drill')) {
          try {
            const firstObj = JSON.parse(calibratedJson) as {
              rubric: {
                overallScore: number;
                dimensions: {
                  intelligibility: number;
                  fluencyAndPacing: number;
                  naturalPhrasing: number;
                  lexicalGrammarRange: number;
                };
              };
            };
            const firstScore = firstObj.rubric?.overallScore ?? -1;
            const inBoundaryZone =
              (firstScore >= 75 && firstScore <= 85) || (firstScore >= 40 && firstScore <= 50);

            if (inBoundaryZone) {
              const samples = [firstObj.rubric];
              for (let extra = 0; extra < 2; extra += 1) {
                const extraUpstream = await fetch(chatUrl, {
                  method: 'POST',
                  signal: AbortSignal.timeout(25_000),
                  headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    model: activeModel,
                    temperature: 0.2,
                    response_format: { type: 'json_object' },
                    messages: [
                      { role: 'system', content: schemaSystemPrompt },
                      { role: 'user', content: userPrompt },
                    ],
                  }),
                });
                if (!extraUpstream.ok) continue;
                const extraData = (await extraUpstream.json()) as {
                  choices?: Array<{ message?: { content?: string } }>;
                };
                const extraCheck = validateGradeOutput(
                  task,
                  extraData.choices?.[0]?.message?.content ?? '',
                );
                if (!extraCheck.ok) continue;
                const extraCal = JSON.parse(
                  applyStrictServerGuardrails(task, extraCheck.normalizedJson, userPrompt),
                ) as { rubric: typeof firstObj.rubric };
                samples.push(extraCal.rubric);
              }
              if (samples.length > 1) {
                const avg = (fn: (r: typeof firstObj.rubric) => number) =>
                  Math.round(samples.reduce((s, r) => s + fn(r), 0) / samples.length);
                const merged = JSON.parse(calibratedJson) as {
                  rubric: typeof firstObj.rubric;
                };
                merged.rubric = {
                  ...merged.rubric,
                  overallScore: avg((r) => r.overallScore),
                  dimensions: {
                    intelligibility: avg((r) => r.dimensions.intelligibility),
                    fluencyAndPacing: avg((r) => r.dimensions.fluencyAndPacing),
                    naturalPhrasing: avg((r) => r.dimensions.naturalPhrasing),
                    lexicalGrammarRange: avg((r) => r.dimensions.lexicalGrammarRange),
                  },
                };
                calibratedJson = JSON.stringify(merged);
              }
            }
          } catch {
            // Keep validated first pass if extra averaging pass fails.
          }
        }

        return jsonResponse(
          { content: calibratedJson, modelUsed: activeModel, tier },
          200,
          corsHeaders,
        );
      }

      attempt += 1;
    }

    throw new HttpError(502, 'invalid_llm_output', 'Grading provider returned invalid JSON schema.');
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
