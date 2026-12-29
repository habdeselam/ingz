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
  ListeningQuestionsOutputSchema,
  stripJsonFences,
  SttRequestSchema,
  TtsRequestSchema,
  YoutubePipelineRequestSchema,
} from '../../supabase/functions/_shared/schemas';
import {
  buildFallbackListeningQuestions,
  buildTranscriptJobStatusRequest,
  buildTranscriptRequest,
  isWatchHtmlEmbeddable,
  parseTranscriptSegments,
  parseYoutubeVideoStatusEmbeddable,
  rankDedicatedChannels,
  selectCatalogCandidates,
  slice45to90,
  type CatalogVideoRow,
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
      'speaking_prompt',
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
    expect(buildSchemaPromptAppendix('speaking_prompt')).toContain('"angleLabel"');
    expect(buildSchemaPromptAppendix('speaking_prompt')).toContain('"talkingPoints"');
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

  it('validates playlist_ids, strictly isolates catalog selection by CEFR, skips long-video intros, and retries LLM 503', () => {
    expect(
      YoutubePipelineRequestSchema.safeParse({
        playlist_ids: ['PLcetZ6gSk96-FECmH9l7Vlx5VDigvgZpt'],
        target_cefr: 'B1',
      }).success,
    ).toBe(true);
    expect(
      YoutubePipelineRequestSchema.safeParse({
        playlist_ids: ['BAD_PLAYLIST'],
      }).success,
    ).toBe(false);

    const catalogRows: CatalogVideoRow[] = [
      {
        id: 'c1',
        playlist_uuid: 'pu1',
        playlist_external_id: 'PLaaaaaaaaaaaaaaaaaa',
        playlist_title: 'B2 Playlist One',
        channel_uuid: 'cu1',
        youtube_video_id: 'vid00000001',
        title: 'B2 Video 1',
        channel_title: 'Vanessa',
        accent_region: 'north_american',
        cefr_level: 'B2',
        duration_sec: 1800,
        playlist_position: 0,
        topic_tags: ['listening'],
        is_active: true,
        transcript_unavailable: false,
        last_served_at: null,
      },
      {
        id: 'c2',
        playlist_uuid: 'pu2',
        playlist_external_id: 'PLbbbbbbbbbbbbbbbbbb',
        playlist_title: 'B2 Playlist Two',
        channel_uuid: 'cu2',
        youtube_video_id: 'vid00000002',
        title: 'B2 Video 2',
        channel_title: 'Greg',
        accent_region: 'british',
        cefr_level: 'B2',
        duration_sec: 2400,
        playlist_position: 0,
        topic_tags: ['listening'],
        is_active: true,
        transcript_unavailable: false,
        last_served_at: null,
      },
      {
        id: 'c3',
        playlist_uuid: 'pu1',
        playlist_external_id: 'PLaaaaaaaaaaaaaaaaaa',
        playlist_title: 'B2 Playlist One',
        channel_uuid: 'cu1',
        youtube_video_id: 'vid00000003',
        title: 'B2 Video 3',
        channel_title: 'Vanessa',
        accent_region: 'north_american',
        cefr_level: 'B2',
        duration_sec: 1200,
        playlist_position: 1,
        topic_tags: ['listening'],
        is_active: true,
        transcript_unavailable: false,
        last_served_at: '2026-12-28T10:00:00Z',
      },
      {
        id: 'c4',
        playlist_uuid: 'pu3',
        playlist_external_id: 'PLcccccccccccccccccc',
        playlist_title: 'A1 Playlist',
        channel_uuid: 'cu3',
        youtube_video_id: 'vid00000004',
        title: 'A1 Should Be Excluded',
        channel_title: 'VOA',
        accent_region: 'north_american',
        cefr_level: 'A1',
        duration_sec: 600,
        playlist_position: 0,
        topic_tags: ['listening'],
        is_active: true,
        transcript_unavailable: false,
        last_served_at: null,
      },
    ];

    const pickedB2 = selectCatalogCandidates(catalogRows, { targetCefr: 'B2', limit: 10 });
    expect(pickedB2.map((r) => r.youtube_video_id)).toEqual([
      'vid00000001',
      'vid00000002',
      'vid00000003',
    ]);
    const filteredPlaylist = selectCatalogCandidates(catalogRows, {
      targetCefr: 'B2',
      requestedPlaylistIds: ['PLbbbbbbbbbbbbbbbbbb'],
    });
    expect(filteredPlaylist.map((r) => r.youtube_video_id)).toEqual(['vid00000002']);

    // Long (>5m) videos skip the first 30s promo/intro bumper.
    const longSegs = Array.from({ length: 40 }, (_, i) => ({
      text: `Spoken sentence number ${i} inside a long English listening lesson with natural rhythm.`,
      startSec: i * 10,
      durationSec: 10,
    }));
    const longSlice = slice45to90(longSegs);
    expect(longSlice).not.toBeNull();
    expect(longSlice!.startSec).toBeGreaterThanOrEqual(30);
    expect(longSlice!.durationSec).toBeGreaterThanOrEqual(45);
    expect(longSlice!.durationSec).toBeLessThanOrEqual(90);

    // 503/429 transient fallback + retry wired in both LLM Edge Functions.
    for (const relPath of ['youtube-pipeline/index.ts', 'grade-attempt/index.ts']) {
      const src = readEdge(relPath);
      expect(src).toContain('TRANSIENT_LLM_STATUSES');
      expect(src).toContain('503');
      expect(src).toContain('resolveFallbackModelName');
      expect(src).toContain('transientRetries');
    }
  });

  it('uses RLS-scoped user_seen_items, fetch timeouts, and schema-valid deterministic fallback questions when LLM returns 503', () => {
    const fallback = buildFallbackListeningQuestions({
      title: 'Everyday English Café Conversation',
      wpm: 142,
      durationSec: 65,
      transcriptText:
        'A lot of learners try to figure out every single word, which does not make sense in real fast conversations.',
      targetCefr: 'B2',
      catalogCefr: 'B2',
    });

    const parsed = ListeningQuestionsOutputSchema.safeParse(fallback);
    expect(parsed.success).toBe(true);
    expect(fallback.difficultyVerification.verifiedCefr).toBe('B2');
    expect(fallback.difficultyVerification.idiomCount).toBe(3);
    expect(fallback.difficultyVerification.idiomsFound).toEqual(
      expect.arrayContaining(['a lot of', 'figure out', 'make sense']),
    );
    expect(fallback.questions).toHaveLength(3);
    for (const q of fallback.questions) {
      expect(q.options).toHaveLength(4);
    }

    const ytSrc = readEdge('youtube-pipeline/index.ts');
    expect(ytSrc).toContain("supabase\n      .from('user_seen_items')");
    expect(ytSrc).not.toContain("admin\n      .from('user_seen_items')");
    expect(ytSrc).toContain('AbortSignal.timeout');
    expect(ytSrc).toContain('buildFallbackListeningQuestions');
    expect(ytSrc).toContain('deterministic-fallback');
  });

  it('filters non-embeddable or private YouTube videos and wires catalog self-healing in youtube-pipeline', () => {
    const statusParsed = parseYoutubeVideoStatusEmbeddable(
      ['vid_ok', 'vid_no_embed', 'vid_private', 'vid_deleted', 'vid_missing'],
      {
        items: [
          {
            id: 'vid_ok',
            status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
          },
          {
            id: 'vid_no_embed',
            status: { embeddable: false, privacyStatus: 'public', uploadStatus: 'processed' },
          },
          {
            id: 'vid_private',
            status: { embeddable: true, privacyStatus: 'private', uploadStatus: 'processed' },
          },
          {
            id: 'vid_deleted',
            status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'deleted' },
          },
        ],
      },
    );
    expect(Array.from(statusParsed.embeddableIds)).toEqual(['vid_ok']);
    expect(statusParsed.blockedIds).toEqual([
      'vid_no_embed',
      'vid_private',
      'vid_deleted',
      'vid_missing',
    ]);

    expect(
      isWatchHtmlEmbeddable('"playabilityStatus":{"status":"OK"},"playableInEmbed":true'),
    ).toBe(true);
    expect(
      isWatchHtmlEmbeddable('"playabilityStatus":{"status":"OK"},"playableInEmbed":false'),
    ).toBe(false);
    expect(isWatchHtmlEmbeddable('"playabilityStatus":{"status":"UNPLAYABLE"}')).toBe(false);

    const ytSrc = readEdge('youtube-pipeline/index.ts');
    expect(ytSrc).toContain('filterEmbeddableVideoIds');
    expect(ytSrc).toContain('deactivateBlockedVideos');
  });
});
