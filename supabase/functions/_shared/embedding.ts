export const TARGET_EMBEDDING_DIMENSION = 384;

/**
 * Normalizes upstream embedding vectors to exactly 384 dimensions.
 * - Rejects non-arrays, vectors shorter than 384 dims, or non-finite values.
 * - Passes through exact 384-d vectors unchanged.
 * - Truncates higher-dimension MRL vectors (e.g. Gemini 3072-d) to the first
 *   384 dimensions and L2-normalizes them so cosine similarity remains accurate.
 */
export function normalizeEmbeddingTo384(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length < TARGET_EMBEDDING_DIMENSION) {
    return null;
  }

  const sliced: number[] = new Array(TARGET_EMBEDDING_DIMENSION);
  for (let i = 0; i < TARGET_EMBEDDING_DIMENSION; i += 1) {
    const val = raw[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return null;
    }
    sliced[i] = val;
  }

  if (raw.length === TARGET_EMBEDDING_DIMENSION) {
    return sliced;
  }

  let sumSq = 0;
  for (let i = 0; i < TARGET_EMBEDDING_DIMENSION; i += 1) {
    sumSq += sliced[i] * sliced[i];
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    return null;
  }

  return sliced.map((val) => val / norm);
}
