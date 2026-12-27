import { getClientEnv } from '../../config/env';
import { getSupabaseClient } from '../../lib/supabase';
import { AdapterError } from '../../repositories/errors';

export const EMBEDDING_DIMENSION = 384;

export interface EmbeddingAdapter {
  embed(text: string): Promise<number[]>;
}

/**
 * Computes cosine similarity between two equal-length vectors.
 * Returns a value in [-1, 1]; identical normalized vectors return 1.0.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function fnv1a32(str: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'of',
  'to',
  'in',
  'for',
  'on',
  'with',
  'as',
  'by',
  'at',
  'is',
  'are',
  'be',
  'this',
  'that',
  'your',
  'you',
  'how',
  'why',
  'what',
]);

/**
 * Deterministic 384-d unit-normalized feature-hashing embedding adapter for offline mode.
 * Combines weighted content tokens + character 4-grams so semantically close/paraphrased
 * prompts produce high cosine similarity (>= 0.85) while distinct topics/angles stay well below 0.85.
 */
export class DeterministicLocalEmbeddingAdapter implements EmbeddingAdapter {
  public async embed(text: string): Promise<number[]> {
    const vec = new Float64Array(EMBEDDING_DIMENSION);
    const normalized = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .trim();
    const words = normalized.split(/\s+/).filter((w) => w.length > 1 && !STOP_WORDS.has(w));

    const addFeature = (feature: string, weight: number) => {
      const h1 = fnv1a32(feature, 0x811c9dc5);
      const h2 = fnv1a32(feature, 0x9e3779b9);
      const index = h1 % EMBEDDING_DIMENSION;
      const sign = (h2 & 1) === 0 ? 1 : -1;
      vec[index] += sign * weight;
    };

    for (const word of words) {
      addFeature(`w:${word}`, 2.5);
      if (word.length >= 4) {
        for (let i = 0; i <= word.length - 4; i += 1) {
          addFeature(`c:${word.slice(i, i + 4)}`, 0.45);
        }
      }
    }

    for (let i = 0; i < words.length - 1; i += 1) {
      addFeature(`b:${words[i]}_${words[i + 1]}`, 1.4);
    }

    let normSq = 0;
    for (let i = 0; i < EMBEDDING_DIMENSION; i += 1) {
      normSq += vec[i] * vec[i];
    }
    const norm = Math.sqrt(normSq);
    if (norm === 0) {
      vec[0] = 1;
      return Array.from(vec);
    }
    return Array.from(vec, (v) => v / norm);
  }
}

/**
 * Fail-closed production embedding adapter calling Supabase Edge Function `/embed`.
 * Throws AdapterError on missing config, missing session, HTTP error, or dimension mismatch.
 */
export class EdgeFunctionEmbeddingAdapter implements EmbeddingAdapter {
  public async embed(text: string): Promise<number[]> {
    const env = getClientEnv();
    const supabase = getSupabaseClient();
    if (!supabase || !env.edgeFunctionBaseUrl) {
      throw new AdapterError('embedding', 'Live embedding Edge Function is not configured.');
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      throw new AdapterError('embedding', 'Authenticated session required for embeddings.');
    }

    const res = await fetch(`${env.edgeFunctionBaseUrl}/embed`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.supabasePublishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      throw new AdapterError('embedding', `Embedding Edge Function failed with HTTP ${res.status}`);
    }
    const payload = (await res.json()) as { embedding?: number[] };
    if (!Array.isArray(payload.embedding) || payload.embedding.length !== EMBEDDING_DIMENSION) {
      throw new AdapterError(
        'embedding',
        `Embedding response missing expected ${EMBEDDING_DIMENSION}-dimension vector.`,
      );
    }
    return payload.embedding;
  }
}
