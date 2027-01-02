import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GradeAttemptRequestSchema,
  resolveServerTier,
  validateGradeOutput,
} from '../../supabase/functions/_shared/schemas';

function readEdge(relPath: string): string {
  return readFileSync(resolve(process.cwd(), 'supabase/functions', relPath), 'utf8');
}

describe('Round 2 — Edge Function Security Layer & grade-attempt Hardening', () => {
  const corsSrc = readEdge('_shared/cors.ts');
  const authSrc = readEdge('_shared/auth.ts');
  const httpSrc = readEdge('_shared/http.ts');
  const gradeSrc = readEdge('grade-attempt/index.ts');

  it('verifies JWT via supabase.auth.getUser without service-role privilege in auth.ts', () => {
    expect(authSrc).toContain('supabase.auth.getUser(token)');
    expect(authSrc).toContain('SUPABASE_ANON_KEY');
    expect(authSrc).not.toMatch(/Deno\.env\.get\(['"]SUPABASE_SERVICE_ROLE_KEY['"]\)/);
  });

  it('enforces explicit ALLOWED_ORIGINS CORS allow-list without wildcard Access-Control-Allow-Origin', () => {
    expect(corsSrc).toContain('ALLOWED_ORIGINS');
    expect(corsSrc).toContain('handleOptions');
    expect(corsSrc).not.toMatch(/['"]Access-Control-Allow-Origin['"]\s*:\s*['"]\*['"]/);
  });

  it('enforces payload size limits, 405 method guard, and server-side tier routing in grade-attempt', () => {
    expect(httpSrc).toContain('readJsonWithLimit');
    expect(gradeSrc).toContain('handleOptions(req)');
    expect(gradeSrc).toContain('405');
    expect(gradeSrc).toContain('requireAuthenticatedUser(req)');
    expect(gradeSrc).toContain('readJsonWithLimit(req, 64_000)');
    expect(gradeSrc).toContain('resolveServerTier(task, sessionType)');
    expect(gradeSrc).toContain('validateGradeOutput(task, content)');
    expect(gradeSrc).not.toMatch(/body\.model\b/);
    expect(gradeSrc).not.toMatch(/mockDb/i);
  });

  it('validates shared Zod request payloads and rejects malicious extra fields or oversized prompts', () => {
    const valid = GradeAttemptRequestSchema.safeParse({
      task: 'placement',
      sessionType: 'placement',
      systemPrompt: 'Grade strictly as JSON.',
      userPrompt: '{"sample":"hello"}',
    });
    expect(valid.success).toBe(true);

    // Client-supplied model override must be rejected (.strict())
    const withModelInjection = GradeAttemptRequestSchema.safeParse({
      task: 'daily_drill',
      systemPrompt: 'Grade strictly as JSON.',
      userPrompt: 'hello',
      model: 'gpt-5-turbo-expensive',
    });
    expect(withModelInjection.success).toBe(false);

    // Unknown mode rejected
    const unknownTask = GradeAttemptRequestSchema.safeParse({
      task: 'delete_database',
      systemPrompt: 'Grade strictly as JSON.',
      userPrompt: 'hello',
    });
    expect(unknownTask.success).toBe(false);

    // Oversized text rejected
    const oversized = GradeAttemptRequestSchema.safeParse({
      task: 'writing_diff',
      systemPrompt: 'Grade strictly as JSON.',
      userPrompt: 'a'.repeat(16_001),
    });
    expect(oversized.success).toBe(false);
  });

  it('routes model tier strictly server-side and rejects malformed LLM outputs', () => {
    expect(resolveServerTier('placement')).toBe('EVAL_MODEL');
    expect(resolveServerTier('attempt', 'level_up_test')).toBe('EVAL_MODEL');
    expect(resolveServerTier('daily_drill', 'daily')).toBe('FAST_MODEL');
    expect(resolveServerTier('writing_diff', 'daily')).toBe('FAST_MODEL');
    expect(resolveServerTier('slang_check')).toBe('FAST_MODEL');
    expect(resolveServerTier('speaking_prompt')).toBe('FAST_MODEL');

    expect(
      GradeAttemptRequestSchema.safeParse({
        task: 'speaking_prompt',
        sessionType: 'daily',
        systemPrompt: 'Generate an engaging speaking prompt as JSON.',
        userPrompt: '{"categoryLabel":"Football & Sports","cefrLevel":"B2"}',
      }).success,
    ).toBe(true);

    expect(validateGradeOutput('placement', '{not json').ok).toBe(false);
    expect(validateGradeOutput('placement', '{"skills":{}}').ok).toBe(false);
    expect(
      validateGradeOutput(
        'slang_check',
        JSON.stringify({
          slangDensityScore: 0.4,
          idiomCount: 3,
          idiomsFound: ['cut corners', 'bite the bullet', 'on the fence'],
          verifiedCefr: 'C1',
          rationale: 'Dense idiomatic usage elevates clip to C1.',
        }),
      ).ok,
    ).toBe(true);
    expect(
      validateGradeOutput(
        'speaking_prompt',
        JSON.stringify({
          prompt: "Break down Real Madrid's latest match like a pundit over coffee.",
          angleLabel: 'Post-match take',
          talkingPoints: ['Turning point', 'Subs impact', 'Player of the match'],
        }),
      ).ok,
    ).toBe(true);
    expect(
      validateGradeOutput(
        'speaking_prompt',
        JSON.stringify({ prompt: 'Too short', angleLabel: 'x', talkingPoints: ['a'] }),
      ).ok,
    ).toBe(false);
  });

  it('verifies client systemPrompt is ignored, internal model names are redacted, and fetch calls use timeouts', () => {
    expect(gradeSrc).toContain('[examinerPrompt, buildSchemaPromptAppendix(task)]');
    expect(gradeSrc).not.toMatch(/\[examinerPrompt,\s*systemPrompt,/);
    expect(gradeSrc).not.toContain('for model "${activeModel}"');
    expect(gradeSrc).toContain('AbortSignal.timeout(');

    const embedSrc = readEdge('embed/index.ts');
    const sttSrc = readEdge('stt-transcribe/index.ts');
    const ttsSrc = readEdge('tts-synthesize/index.ts');
    const ytSrc = readEdge('youtube-pipeline/index.ts');

    expect(embedSrc).toContain('AbortSignal.timeout(');
    expect(sttSrc).toContain('AbortSignal.timeout(');
    expect(sttSrc).toContain('ownerSegment !== user.id');
    expect(ttsSrc).toContain('AbortSignal.timeout(');
    expect(ttsSrc).toContain('MAX_TTS_AUDIO_BYTES');
    expect(ytSrc).toContain('SYNC_ADMIN_TOKEN');
  });
});
