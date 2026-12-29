// Shared Edge Function model-tier resolver (server-only runtime).
// Exact provider keys and model names are read exclusively from Deno secrets.

export type { ServerModelTier } from './schemas.ts';

function readEnv(key: string): string | undefined {
  const deno = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno;
  const raw = deno?.env?.get(key);
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().replace(/^['"]|['"]$/g, '');
  return cleaned.length > 0 ? cleaned : undefined;
}

export interface ModelOverrides {
  fastModel?: string;
  evalModel?: string;
}

export function resolveModelName(
  tier: 'FAST_MODEL' | 'EVAL_MODEL',
  overrides?: ModelOverrides,
): string {
  if (tier === 'EVAL_MODEL') {
    const override = overrides?.evalModel?.trim();
    return override || readEnv('LLM_EVAL_MODEL') || 'gpt-4o';
  }
  const override = overrides?.fastModel?.trim();
  return override || readEnv('LLM_FAST_MODEL') || 'gpt-4o-mini';
}

/**
 * Returns the opposite explicitly-configured model when the primary model 404s.
 * Never falls back to hardcoded OpenAI defaults.
 */
export function resolveFallbackModelName(
  primaryModel: string,
  tier: 'FAST_MODEL' | 'EVAL_MODEL',
  overrides?: ModelOverrides,
): string | null {
  const alternateRaw =
    tier === 'FAST_MODEL'
      ? (overrides?.evalModel ?? readEnv('LLM_EVAL_MODEL'))
      : (overrides?.fastModel ?? readEnv('LLM_FAST_MODEL'));
  const alternate = alternateRaw?.trim().replace(/^['"]|['"]$/g, '');
  if (!alternate || alternate === primaryModel) {
    return null;
  }
  return alternate;
}

/**
 * Normalizes LLM_BASE_URL into a full OpenAI-compatible `/chat/completions` URL.
 * - Trims whitespace, surrounding quotes, and trailing slashes.
 * - Avoids doubling `/chat/completions`.
 * - Normalizes Gemini native base URLs missing `/openai` to `/v1beta/openai/chat/completions`.
 */
export function buildChatCompletionsUrl(rawBaseUrl?: string): string {
  const source =
    rawBaseUrl !== undefined
      ? rawBaseUrl.trim().replace(/^['"]|['"]$/g, '')
      : (readEnv('LLM_BASE_URL') ?? 'https://api.openai.com/v1');
  const clean = (source || 'https://api.openai.com/v1').replace(/\/+$/, '');

  if (clean.endsWith('/chat/completions')) {
    return clean;
  }

  try {
    const parsed = new URL(clean);
    if (
      parsed.host === 'generativelanguage.googleapis.com' &&
      !parsed.pathname.includes('/openai')
    ) {
      return 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
    }
  } catch {
    // Fall through to simple suffix append if URL parsing fails.
  }

  return `${clean}/chat/completions`;
}

/**
 * Produces a redacted, query-string-free diagnostic summary for upstream LLM errors.
 */
export function safeLlmErrorSummary(
  status: number,
  bodyText: string,
  endpointUrl: string,
  model: string,
): { hostPath: string; snippet: string } {
  let hostPath = 'unknown-host';
  try {
    const parsed = new URL(endpointUrl);
    hostPath = `${parsed.host}${parsed.pathname}`;
  } catch {
    hostPath = endpointUrl.split('?')[0] ?? 'unknown-host';
  }

  const sanitized = bodyText
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .trim();

  const prefix = `[${status} ${model}] `;
  const maxBody = Math.max(0, 180 - prefix.length);
  const snippet = sanitized.length > maxBody ? `${sanitized.slice(0, maxBody)}` : sanitized;

  return {
    hostPath,
    snippet: snippet || `HTTP ${status}`,
  };
}
