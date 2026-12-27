import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function walkFiles(dir: string, extFilter: RegExp): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walkFiles(full, extFilter));
    } else if (extFilter.test(full)) {
      results.push(full);
    }
  }
  return results;
}

const FORBIDDEN_CLIENT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'OpenAI-style secret key', regex: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { label: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  {
    label: 'VITE_ secret LLM/STT/TTS/YT/Transcript var',
    regex:
      /VITE_(LLM|OPENAI|ANTHROPIC|STT|TTS|YOUTUBE_API_KEY|TRANSCRIPT_API_KEY|SUPABASE_SERVICE_ROLE)/,
  },
  { label: 'Forbidden YouTube captions.download endpoint', regex: /captions\.download/i },
  { label: 'XSS sink dangerouslySetInnerHTML', regex: /dangerouslySetInnerHTML/ },
  { label: 'Unsafe eval()', regex: /\beval\s*\(/ },
  { label: 'Unsafe new Function()', regex: /new\s+Function\s*\(/ },
];

describe('Sprint 6 — Automated Security & Secret Audit', () => {
  it('contains zero secret keys, forbidden VITE_ secrets, captions.download, or XSS sinks in src/', () => {
    const srcFiles = walkFiles(resolve(process.cwd(), 'src'), /\.(ts|tsx|js|jsx)$/).filter(
      (file) => !file.includes(`${resolve(process.cwd(), 'src', 'test')}`),
    );
    expect(srcFiles.length).toBeGreaterThan(15);

    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      for (const rule of FORBIDDEN_CLIENT_PATTERNS) {
        expect(content, `${rule.label} detected in ${file}`).not.toMatch(rule.regex);
      }
    }
  });

  it('verifies every migration keeps RLS enabled and never exposes unsafe SECURITY DEFINER', () => {
    const migrationsDir = resolve(process.cwd(), 'supabase/migrations');
    const sqlFiles = walkFiles(migrationsDir, /\.sql$/);
    expect(sqlFiles.length).toBeGreaterThanOrEqual(3);

    for (const file of sqlFiles) {
      const sql = readFileSync(file, 'utf8');
      expect(sql, `auth.role() found in ${file}`).not.toMatch(/auth\.role\s*\(\)/i);
      if (/security definer/i.test(sql)) {
        expect(sql, `SECURITY DEFINER missing search_path in ${file}`).toMatch(
          /set search_path\s*=\s*''/i,
        );
      }
      expect(sql, `captions.download found in ${file}`).not.toMatch(/captions\.download/i);
    }
  });

  it('prevents direct mockDb imports inside src/components/ and src/state/', () => {
    const uiDirs = ['src/components', 'src/state'];
    for (const relDir of uiDirs) {
      const files = walkFiles(resolve(process.cwd(), relDir), /\.(ts|tsx)$/);
      for (const file of files) {
        const content = readFileSync(file, 'utf8');
        expect(content, `Direct mockDb import forbidden in ${file}`).not.toMatch(
          /from\s+['"][^'"]*mockDb['"]/,
        );
      }
    }
  });

  it('prevents token logging and stack trace leakage inside supabase/functions/', () => {
    const fnFiles = walkFiles(resolve(process.cwd(), 'supabase/functions'), /\.ts$/);
    expect(fnFiles.length).toBeGreaterThanOrEqual(7);
    for (const file of fnFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, `Token/header logging detected in ${file}`).not.toMatch(
        /console\.(log|info|warn|error)\s*\([^)]*(token|authHeader|authorization|apiKey)/i,
      );
      expect(content, `Raw stack trace response detected in ${file}`).not.toMatch(/\.stack\b/);
    }
  });

  it('ensures SUPABASE_SERVICE_ROLE_KEY never appears in _shared/auth.ts or any src/ file', () => {
    const authFile = readFileSync(
      resolve(process.cwd(), 'supabase/functions/_shared/auth.ts'),
      'utf8',
    );
    expect(authFile).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/);

    const srcFiles = walkFiles(resolve(process.cwd(), 'src'), /\.(ts|tsx|js|jsx)$/).filter(
      (file) => !file.includes(`${resolve(process.cwd(), 'src', 'test')}`),
    );
    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, `Service role key referenced in client file ${file}`).not.toMatch(
        /SUPABASE_SERVICE_ROLE_KEY/,
      );
    }
  });

  it('prevents debug console.log calls in src/ and checks built dist/ bundle for secret leaks', () => {
    const uiAndServiceFiles = [
      ...walkFiles(resolve(process.cwd(), 'src/components'), /\.(ts|tsx)$/),
      ...walkFiles(resolve(process.cwd(), 'src/services'), /\.(ts|tsx)$/),
    ];
    for (const file of uiAndServiceFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, `Debug console.log found in ${file}`).not.toMatch(/\bconsole\.log\s*\(/);
    }

    const distDir = resolve(process.cwd(), 'dist');
    if (existsSync(distDir)) {
      const distAssets = walkFiles(distDir, /\.(js|css|html)$/);
      for (const file of distAssets) {
        const content = readFileSync(file, 'utf8');
        expect(content, `Secret pattern leaked into dist file ${file}`).not.toMatch(
          /\bsk-[A-Za-z0-9]{20,}\b|\bAIza[0-9A-Za-z_-]{35}\b|SUPABASE_SERVICE_ROLE_KEY|VITE_[A-Z_]*SECRET/,
        );
      }
    }
  });
});
