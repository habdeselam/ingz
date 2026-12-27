import type { DiffToken } from './types';

function tokenize(text: string): string[] {
  return text.trim().length === 0 ? [] : text.trim().split(/\s+/);
}

/**
 * Computes a deterministic word-level Longest Common Subsequence (LCS) diff
 * between an original learner draft and a revised tone output.
 */
export function computeWordDiff(original: string, revised: string): DiffToken[] {
  const a = tokenize(original);
  const b = tokenize(revised);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i].toLowerCase() === b[j].toLowerCase()) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (a[i].toLowerCase() === b[j].toLowerCase()) {
      tokens.push({ type: 'unchanged', value: b[j] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ type: 'removed', value: a[i] });
      i += 1;
    } else {
      tokens.push({ type: 'added', value: b[j] });
      j += 1;
    }
  }

  while (i < m) {
    tokens.push({ type: 'removed', value: a[i] });
    i += 1;
  }
  while (j < n) {
    tokens.push({ type: 'added', value: b[j] });
    j += 1;
  }

  return tokens;
}

export function summarizeDiffStats(tokens: DiffToken[]): {
  added: number;
  removed: number;
  unchanged: number;
} {
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const token of tokens) {
    if (token.type === 'added') added += 1;
    else if (token.type === 'removed') removed += 1;
    else unchanged += 1;
  }
  return { added, removed, unchanged };
}
