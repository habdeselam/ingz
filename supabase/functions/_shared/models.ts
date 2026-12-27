// Shared Edge Function model-tier resolver (server-only runtime).
// Exact provider keys and model names are read exclusively from Deno secrets.

export type ServerModelTier = 'FAST_MODEL' | 'EVAL_MODEL';

export function resolveModelName(tier: ServerModelTier): string {
  if (tier === 'EVAL_MODEL') {
    return Deno.env.get('LLM_EVAL_MODEL') ?? 'gpt-4o';
  }
  return Deno.env.get('LLM_FAST_MODEL') ?? 'gpt-4o-mini';
}

export function getCorsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
  };
}
