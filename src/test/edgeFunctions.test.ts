import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EmbedRequestSchema,
  SttRequestSchema,
  TtsRequestSchema,
  YoutubePipelineRequestSchema,
} from '../../supabase/functions/_shared/schemas';

function readEdge(relPath: string): string {
  return readFileSync(resolve(process.cwd(), 'supabase/functions', relPath), 'utf8');
}

describe('Round 3 — Edge Functions (embed, stt, tts, youtube-pipeline)', () => {
  const functions = [
    'embed/index.ts',
    'stt-transcribe/index.ts',
    'tts-synthesize/index.ts',
    'youtube-pipeline/index.ts',
  ];

  it('replaces all 501 stubs and applies shared security guards uniformly', () => {
    for (const relPath of functions) {
      const src = readEdge(relPath);
      expect(src, `${relPath} still contains 501`).not.toMatch(/\b501\b/);
      expect(src).toContain('handleOptions(req)');
      expect(src).toContain('405');
      expect(src).toContain('requireAuthenticatedUser(req)');
      expect(src).toContain('readJsonWithLimit(');
      expect(src).toContain('errorResponse(err, corsHeaders)');
    }
  });

  it('enforces ownership prefix and blocks path traversal in stt-transcribe', () => {
    const src = readEdge('stt-transcribe/index.ts');
    expect(src).toContain("audioPath.includes('..')");
    expect(src).toContain('!audioPath.startsWith(`${user.id}/`)');
    expect(src).toContain('403');
    expect(src).toContain('verbose_json');
    expect(src).toContain('PAUSE_THRESHOLD_MS = 800');
  });

  it('checks SHA-256 tts-cache BEFORE calling upstream TTS provider', () => {
    const src = readEdge('tts-synthesize/index.ts');
    const cacheCheckIdx = src.indexOf("from('tts_audio_cache')");
    const upstreamIdx = src.indexOf('fetch(ttsUrl');
    expect(cacheCheckIdx).toBeGreaterThan(-1);
    expect(upstreamIdx).toBeGreaterThan(cacheCheckIdx);
    expect(src).toContain('cache_hit: true');
    expect(src).toContain('cache_hit: false');
    expect(src).toContain('createServiceWriteClient()');
  });

  it('never references restricted YouTube caption downloads in youtube-pipeline', () => {
    const src = readEdge('youtube-pipeline/index.ts');
    expect(src).not.toMatch(/captions\.download/i);
    expect(src).toContain('TRANSCRIPT_API_URL');
    expect(src).toContain('TRANSCRIPT_API_KEY');
    expect(src).toContain('slice45to90');
    expect(src).toContain('ListeningQuestionsOutputSchema');
  });

  it('validates Round 3 Zod request schemas and rejects malformed/traversal/oversized inputs', () => {
    expect(EmbedRequestSchema.safeParse({ text: 'hello world' }).success).toBe(true);
    expect(EmbedRequestSchema.safeParse({ text: 'a'.repeat(8001) }).success).toBe(false);

    expect(
      SttRequestSchema.safeParse({
        audio_path: '00000000-0000-4000-8000-000000000001/att_1.mp4',
      }).success,
    ).toBe(true);
    expect(
      SttRequestSchema.safeParse({
        audio_path: '../other-user/secret.mp4',
      }).success,
    ).toBe(false);

    expect(TtsRequestSchema.safeParse({ text: 'Natural rewrite.', voice: 'alloy' }).success).toBe(
      true,
    );
    expect(TtsRequestSchema.safeParse({ text: 'x'.repeat(2001) }).success).toBe(false);

    expect(
      YoutubePipelineRequestSchema.safeParse({
        interest: 'technology',
        target_cefr: 'B2',
        max_candidates: 5,
      }).success,
    ).toBe(true);
    expect(
      YoutubePipelineRequestSchema.safeParse({
        max_candidates: 11,
      }).success,
    ).toBe(false);
    expect(
      YoutubePipelineRequestSchema.safeParse({
        video_id: 'bad/id',
      }).success,
    ).toBe(false);
  });
});
