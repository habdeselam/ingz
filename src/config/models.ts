import type { SessionType } from '../domain/types';

/**
 * Dual model-tier config for 2-year low/free cost optimization.
 * Exact provider model identifiers are configured server-side in Supabase Edge Functions
 * via LLM_FAST_MODEL and LLM_EVAL_MODEL secrets.
 */
export type ModelTier = 'FAST_MODEL' | 'EVAL_MODEL';

export const MODEL_TIER_LABELS: Record<ModelTier, string> = {
  FAST_MODEL: 'fast-tier (daily drills, diffs, prompt gen)',
  EVAL_MODEL: 'eval-tier (placement & level-up exams)',
};

export function selectModelTier(sessionType: SessionType): ModelTier {
  if (sessionType === 'placement' || sessionType === 'level_up_test') {
    return 'EVAL_MODEL';
  }
  return 'FAST_MODEL';
}
