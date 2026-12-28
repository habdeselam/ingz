import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeEmbeddingTo384 } from '../../supabase/functions/_shared/embedding';
import {
  buildChatCompletionsUrl,
  resolveFallbackModelName,
  resolveModelName,
  safeLlmErrorSummary,
} from '../../supabase/functions/_shared/models';
import {
  buildSchemaPromptAppendix,
  EmbedRequestSchema,
  stripJsonFences,
  SttRequestSchema,
  TtsRequestSchema,
  YoutubePipelineRequestSchema,
} from '../../supabase/functions/_shared/schemas';
import {
  buildTranscriptJobStatusRequest,
  buildTranscriptRequest,
  parseTranscriptSegments,
  rankDedicatedChannels,
  slice45to90,
  type DedicatedChannelRow,
} from '../../supabase/functions/_shared/transcript';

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
    expect(src).toContain('PAUSE_THRESHOLD_MS = 250');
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
    expect(src).toContain('buildChatCompletionsUrl');
    expect(src).toContain('transcript_rate_limited');
    expect(src).toContain('429');
    expect(src).toContain('rankDedicatedChannels');
    expect(src).toContain('last_fetched_at');
    expect(src).not.toContain('Math.random');
    expect(src).not.toContain('runSearch(undefined');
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
    expect(
      YoutubePipelineRequestSchema.safeParse({
        exclude_video_ids: ['M7lc1UVf-VE', 'aqz-KE-bpKQ'],
      }).success,
    ).toBe(true);
    expect(
      YoutubePipelineRequestSchema.safeParse({
        exclude_video_ids: ['too-short'],
      }).success,
    ).toBe(false);
  });

  it('strips markdown JSON fences and provides exact schema appendices for all task types', () => {
    expect(stripJsonFences('```json\n{"ok":true}\n```')).toBe('{"ok":true}');
    expect(stripJsonFences('  ```\n{"ok":1}\n```  ')).toBe('{"ok":1}');
    expect(stripJsonFences('{"plain":true}')).toBe('{"plain":true}');

    const tasks = [
      'placement',
      'attempt',
      'daily_drill',
      'writing',
      'writing_diff',
      'listening_questions',
      'slang_check',
      'listening_verify',
    ] as const;
    for (const task of tasks) {
      const appendix = buildSchemaPromptAppendix(task);
      expect(appendix).toContain('strict valid JSON');
      expect(appendix).toContain('camelCase');
    }
    expect(buildSchemaPromptAppendix('placement')).toContain('"overallSummary"');
    expect(buildSchemaPromptAppendix('writing_diff')).toContain('"conversational"');
    expect(buildSchemaPromptAppendix('listening_questions')).toContain('"difficultyVerification"');
    expect(buildSchemaPromptAppendix('slang_check')).toContain('"slangDensityScore"');
  });

  it('normalizes 3072-d MRL vectors to unit-norm 384-d and rejects invalid embeddings', () => {
    const exact = Array.from({ length: 384 }, (_, i) => i * 0.01);
    expect(normalizeEmbeddingTo384(exact)).toEqual(exact);

    const mrl3072 = Array.from({ length: 3072 }, (_, i) => (i < 384 ? 3 : 99));
    const truncated = normalizeEmbeddingTo384(mrl3072);
    expect(truncated).not.toBeNull();
    expect(truncated).toHaveLength(384);
    const norm = Math.sqrt(truncated!.reduce((sum, val) => sum + val * val, 0));
    expect(norm).toBeCloseTo(1.0, 6);

    expect(normalizeEmbeddingTo384(Array.from({ length: 383 }, () => 1))).toBeNull();
    expect(normalizeEmbeddingTo384(Array.from({ length: 384 }, () => 0))).toHaveLength(384);
    const withNaN = Array.from({ length: 384 }, () => 1);
    withNaN[10] = Number.NaN;
    expect(normalizeEmbeddingTo384(withNaN)).toBeNull();
    expect(normalizeEmbeddingTo384(Array.from({ length: 768 }, () => 0))).toBeNull();
  });

  it('builds Supadata vs generic transcript requests and parses ms vs sec segments', () => {
    const supadataReq = buildTranscriptRequest(
      'https://api.supadata.ai/v1/transcript/',
      'sd_test',
      'M7lc1UVf-VE',
    );
    expect(supadataReq.url).toBe(
      'https://api.supadata.ai/v1/transcript?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DM7lc1UVf-VE&lang=en&text=false',
    );
    expect(supadataReq.headers).toEqual({ 'x-api-key': 'sd_test' });

    const genericReq = buildTranscriptRequest(
      'https://transcript.example.com/v1',
      'tok_123',
      'M7lc1UVf-VE',
    );
    expect(genericReq.url).toBe('https://transcript.example.com/v1?videoId=M7lc1UVf-VE');
    expect(genericReq.headers).toEqual({ Authorization: 'Bearer tok_123' });

    expect(
      parseTranscriptSegments({
        lang: 'en',
        content: [
          { text: 'Hello world', offset: 2500, duration: 4000 },
          { text: '   ', offset: 6500, duration: 1000 },
        ],
      }),
    ).toEqual([{ text: 'Hello world', startSec: 2.5, durationSec: 4 }]);

    expect(
      parseTranscriptSegments({
        segments: [{ text: 'Second format', startSec: 10, durationSec: 8 }],
      }),
    ).toEqual([{ text: 'Second format', startSec: 10, durationSec: 8 }]);

    expect(
      parseTranscriptSegments({
        status: 'completed',
        result: {
          content: [{ text: 'Nested async chunk', offset: 1500, duration: 3000 }],
        },
      }),
    ).toEqual([{ text: 'Nested async chunk', startSec: 1.5, durationSec: 3 }]);

    expect(
      buildTranscriptJobStatusRequest(
        'https://api.supadata.ai/v1/transcript/',
        'sd_test',
        'job-99',
      ),
    ).toEqual({
      url: 'https://api.supadata.ai/v1/transcript/job-99',
      headers: { 'x-api-key': 'sd_test' },
    });
    expect(
      buildTranscriptJobStatusRequest('https://transcript.example.com/v1', 'tok_1', 'job/1'),
    ).toEqual({
      url: 'https://transcript.example.com/v1/job%2F1',
      headers: { Authorization: 'Bearer tok_1' },
    });
  });

  it('normalizes LLM chat completions URLs, fallback models, and redacted error summaries', () => {
    expect(buildChatCompletionsUrl('')).toBe('https://api.openai.com/v1/chat/completions');
    expect(
      buildChatCompletionsUrl(' "https://generativelanguage.googleapis.com/v1beta/openai/" '),
    ).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
    expect(buildChatCompletionsUrl('https://generativelanguage.googleapis.com/v1beta')).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    );
    expect(buildChatCompletionsUrl('https://api.openai.com/v1/chat/completions/')).toBe(
      'https://api.openai.com/v1/chat/completions',
    );

    expect(
      resolveModelName('FAST_MODEL', {
        fastModel: 'gemini-2.5-flash',
        evalModel: 'gemini-2.5-pro',
      }),
    ).toBe('gemini-2.5-flash');
    expect(
      resolveFallbackModelName('gemini-2.5-flash', 'FAST_MODEL', {
        fastModel: 'gemini-2.5-flash',
        evalModel: 'gemini-2.5-pro',
      }),
    ).toBe('gemini-2.5-pro');
    expect(resolveFallbackModelName('gpt-4o-mini', 'FAST_MODEL')).toBeNull();

    const summary = safeLlmErrorSummary(
      404,
      'Model not found for AIzaSyFakeSecretKey1234567890 and sk-FakeOpenAISecretKey9876543210 Bearer abc.def.ghi',
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions?key=secret123',
      'gemini-old',
    );
    expect(summary.hostPath).toBe(
      'generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    );
    expect(summary.snippet).not.toContain('AIzaSyFakeSecretKey');
    expect(summary.snippet).not.toContain('sk-FakeOpenAISecretKey');
    expect(summary.snippet).not.toContain('abc.def.ghi');
    expect(summary.hostPath).not.toContain('secret123');
  });

  it('slices 45-90s windows, strips [Music] tags, and skips short intro bumpers', () => {
    const shortSegs = [
      { text: '[Music]', startSec: 0, durationSec: 10 },
      { text: 'Short intro only.', startSec: 10, durationSec: 20 },
    ];
    expect(slice45to90(shortSegs)).toBeNull();

    const introAndBody = [
      { text: '[Music] ♪ intro ♪', startSec: 0, durationSec: 4 },
      { text: 'Welcome back everyone.', startSec: 4, durationSec: 4 },
      ...Array.from({ length: 12 }, (_, idx) => ({
        text: `Segment ${idx} explains practical trade-offs in software engineering teams under tight deadlines.`,
        startSec: 8 + idx * 10,
        durationSec: 10,
      })),
    ];
    const sliced = slice45to90(introAndBody);
    expect(sliced).not.toBeNull();
    expect(sliced!.startSec).toBeGreaterThanOrEqual(8);
    expect(sliced!.durationSec).toBeGreaterThanOrEqual(45);
    expect(sliced!.durationSec).toBeLessThanOrEqual(90);
    expect(sliced!.text).not.toMatch(/\[Music\]|♪/i);
  });

  it('deterministically ranks dedicated English channels by CEFR proximity, round-robin cursor, and explicit selection', () => {
    const sample: DedicatedChannelRow[] = [
      {
        id: '1',
        channel_id: 'UCz4tgANd4yy8Oe0iXCdSWfA',
        title: 'English with Lucy',
        topic_tags: ['listening', 'idioms'],
        accent_region: 'british',
        base_cefr_hint: 'C1',
        last_fetched_at: '2026-12-28T10:00:00Z',
      },
      {
        id: '2',
        channel_id: 'UCKyTokYo0nK2OA-az-sDijA',
        title: 'VOA Learning English',
        topic_tags: ['listening', 'news'],
        accent_region: 'north_american',
        base_cefr_hint: 'A1',
        last_fetched_at: null,
      },
      {
        id: '3',
        channel_id: 'UCxJGMJbjokfnr2-s4_RXPxQ',
        title: 'Speak English With Vanessa',
        topic_tags: ['listening', 'conversation'],
        accent_region: 'north_american',
        base_cefr_hint: 'B2',
        last_fetched_at: '2026-12-28T12:00:00Z',
      },
      {
        id: '4',
        channel_id: 'UCLvWfeNuywHjhxI17zkMqBg',
        title: 'English with Greg',
        topic_tags: ['listening', 'pronunciation'],
        accent_region: 'british',
        base_cefr_hint: 'B2',
        last_fetched_at: null,
      },
      {
        id: '5',
        channel_id: 'UCvn_XCl_mgQmt3sD753zdJA',
        title: "Rachel's English",
        topic_tags: ['listening', 'pronunciation'],
        accent_region: 'north_american',
        base_cefr_hint: 'B2',
        last_fetched_at: '2026-12-28T08:00:00Z',
      },
    ];

    const forA1 = rankDedicatedChannels(sample, { targetCefr: 'A1' });
    expect(forA1[0].title).toBe('VOA Learning English');

    const forC1 = rankDedicatedChannels(sample, { targetCefr: 'C1' });
    expect(forC1[0].title).toBe('English with Lucy');

    const forB2 = rankDedicatedChannels(sample, { targetCefr: 'B2' });
    expect(forB2.slice(0, 3).map((ch) => ch.title)).toEqual([
      'English with Greg',
      "Rachel's English",
      'Speak English With Vanessa',
    ]);

    const explicit = rankDedicatedChannels(sample, {
      targetCefr: 'A1',
      requestedChannelIds: ['UCz4tgANd4yy8Oe0iXCdSWfA', 'UCxJGMJbjokfnr2-s4_RXPxQ'],
    });
    expect(explicit.map((ch) => ch.title)).toEqual([
      'English with Lucy',
      'Speak English With Vanessa',
    ]);
  });
});
