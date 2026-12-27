/**
 * Normalizes text for deterministic content-hash caching across TTS rewrites
 * and generated YouTube listening questions.
 */
export function normalizeForHash(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

function fnv1aHex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Computes a normalized SHA-256 hex digest using Web Crypto when available,
 * with a deterministic multi-seed fallback for restricted environments.
 */
export async function sha256Hex(raw: string): Promise<string> {
  const normalized = normalizeForHash(raw);
  const subtle = globalThis.crypto?.subtle;
  if (subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(normalized);
    const buffer = await subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  return [
    fnv1aHex(normalized, 0x811c9dc5),
    fnv1aHex(normalized, 0x9e3779b9),
    fnv1aHex(normalized, 0x85ebca6b),
    fnv1aHex(normalized, 0xc2b2ae35),
    fnv1aHex(normalized, 0x27d4eb2f),
    fnv1aHex(normalized, 0x165667b1),
    fnv1aHex(normalized, 0x7feb352d),
    fnv1aHex(normalized, 0x846ca68b),
  ].join('');
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function newUuid(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function stableId(prefix = 'id'): string {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
