// Shared Edge Function model-tier resolver (server-only runtime).
// Exact provider keys and model names are read exclusively from Deno secrets.

export type { ServerModelTier } from './schemas.ts';

export function resolveModelName(tier: 'FAST_MODEL' | 'EVAL_MODEL'): string {
  if (tier === 'EVAL_MODEL') {
    return Deno.env.get('LLM_EVAL_MODEL') ?? 'gpt-4o';
  }
  return Deno.env.get('LLM_FAST_MODEL') ?? 'gpt-4o-mini';
}
