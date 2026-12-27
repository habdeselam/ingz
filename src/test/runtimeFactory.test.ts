import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as envModule from '../config/env';
import { isUuid, newUuid } from '../lib/hash';
import { mockDb } from '../lib/mockDb';
import * as supabaseModule from '../lib/supabase';
import { AdapterError, RepositoryError, RuntimeConfigError } from '../repositories/errors';
import { MockCoachRepository } from '../repositories/mockCoachRepository';
import { SupabaseCoachRepository } from '../repositories/supabaseCoachRepository';
import { createRuntimeServices, resetRuntimeServicesForTests } from '../services/runtimeFactory';
import { EdgeFunctionLLMAdapter, MockLLMAdapter } from '../services/adapters/llmAdapter';
import { EdgeFunctionSTTAdapter, MockSTTAdapter } from '../services/adapters/sttAdapter';
import { CachedEdgeTTSAdapter, MockTTSAdapter } from '../services/adapters/ttsAdapter';
import {
  DeterministicLocalEmbeddingAdapter,
  EdgeFunctionEmbeddingAdapter,
} from '../services/adapters/embeddingAdapter';
import {
  MockYouTubeTranscriptProvider,
  ThirdPartyTranscriptApiProvider,
} from '../services/adapters/youtubeAdapter';

function makeFakeSupabaseClient(errorMessage?: string): SupabaseClient {
  const response = errorMessage
    ? { data: null, error: { message: errorMessage } }
    : { data: [], error: null };

  const builder = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue(response),
    maybeSingle: vi.fn().mockResolvedValue(response),
    single: vi.fn().mockResolvedValue(response),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    upsert: vi.fn().mockReturnThis(),
  };

  return {
    from: vi.fn().mockReturnValue(builder),
    rpc: vi.fn().mockResolvedValue(response),
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    },
  } as unknown as SupabaseClient;
}

describe('Round 1 — Runtime Adapter Factory & Fail-Closed Repository', () => {
  beforeEach(() => {
    mockDb.reset();
    resetRuntimeServicesForTests();
  });

  it('resolves MockCoachRepository and mock adapters when useMocks is true', () => {
    const runtime = createRuntimeServices({ useMocks: true, supabaseClient: null });
    expect(runtime.mode).toBe('mock');
    expect(runtime.repository).toBeInstanceOf(MockCoachRepository);
    expect(runtime.llm).toBeInstanceOf(MockLLMAdapter);
    expect(runtime.stt).toBeInstanceOf(MockSTTAdapter);
    expect(runtime.tts).toBeInstanceOf(MockTTSAdapter);
    expect(runtime.embeddings).toBeInstanceOf(DeterministicLocalEmbeddingAdapter);
    expect(runtime.transcriptProvider).toBeInstanceOf(MockYouTubeTranscriptProvider);
  });

  it('resolves SupabaseCoachRepository and live Edge adapters when useMocks is false with client', () => {
    const fakeClient = makeFakeSupabaseClient();
    const runtime = createRuntimeServices({ useMocks: false, supabaseClient: fakeClient });
    expect(runtime.mode).toBe('live');
    expect(runtime.repository).toBeInstanceOf(SupabaseCoachRepository);
    expect(runtime.llm).toBeInstanceOf(EdgeFunctionLLMAdapter);
    expect(runtime.stt).toBeInstanceOf(EdgeFunctionSTTAdapter);
    expect(runtime.tts).toBeInstanceOf(CachedEdgeTTSAdapter);
    expect(runtime.embeddings).toBeInstanceOf(EdgeFunctionEmbeddingAdapter);
    expect(runtime.transcriptProvider).toBeInstanceOf(ThirdPartyTranscriptApiProvider);
  });

  it('fails closed with RuntimeConfigError when useMocks is false and supabaseClient is null', () => {
    expect(() => createRuntimeServices({ useMocks: false, supabaseClient: null })).toThrow(
      RuntimeConfigError,
    );
  });

  it('propagates typed RepositoryError on live Supabase failures without falling back to mockDb', async () => {
    const failingClient = makeFakeSupabaseClient('permission denied for table skill_levels');
    const runtime = createRuntimeServices({ useMocks: false, supabaseClient: failingClient });

    await expect(runtime.repository.getSkillLevels('user-1')).rejects.toBeInstanceOf(
      RepositoryError,
    );
    await expect(
      runtime.repository.checkPromptRedundancy('user-1', 'speaking', 'k1', [0, 1]),
    ).rejects.toBeInstanceOf(RepositoryError);
    // mockDb must remain completely untouched
    expect(mockDb.getSkillLevels('user-1')).toHaveLength(0);
  });

  it('forbids direct client writes to shared cache tables in SupabaseCoachRepository', async () => {
    const fakeClient = makeFakeSupabaseClient();
    const repo = new SupabaseCoachRepository(fakeClient);
    await expect(
      repo.saveTtsCache({
        cacheHash: 'abc',
        normalizedText: 'hello',
        voiceId: 'v1',
        storagePath: 'tts-cache/abc.mp3',
        durationMs: 1000,
        createdAt: new Date().toISOString(),
      }),
    ).rejects.toBeInstanceOf(RepositoryError);
  });

  it('generates valid RFC-4122 UUIDs via newUuid()', () => {
    const id = newUuid();
    expect(isUuid(id)).toBe(true);
    expect(isUuid('sess_placement_123')).toBe(false);
  });

  it('falls back to web_speech on TTS HTTP 503 while failing closed on HTTP 502', async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          createSignedUrl: vi.fn().mockResolvedValue({ data: null }),
        }),
      },
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'jwt-test' } } }),
      },
    } as unknown as SupabaseClient;

    const envSpy = vi.spyOn(envModule, 'getClientEnv').mockReturnValue({
      supabaseUrl: 'https://example.supabase.co',
      supabasePublishableKey: 'sb_publishable_test',
      edgeFunctionBaseUrl: 'https://example.supabase.co/functions/v1',
      useMocks: false,
    });
    const clientSpy = vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue(fakeSupabase);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'service_unavailable' }), { status: 503 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'upstream_tts_error' }), { status: 502 }),
      );

    const hadSpeech = 'speechSynthesis' in window;
    const prevSpeech = (window as unknown as Record<string, unknown>).speechSynthesis;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel: vi.fn(), speak: vi.fn() },
    });

    try {
      const adapter = new CachedEdgeTTSAdapter();
      const fallback = await adapter.synthesize('Natural native rewrite.');
      expect(fallback.mode).toBe('web_speech');
      expect(fallback.audioUrl).toBeNull();
      expect(fallback.fromCache).toBe(false);

      await expect(adapter.synthesize('Another rewrite.')).rejects.toBeInstanceOf(AdapterError);
    } finally {
      if (hadSpeech) {
        Object.defineProperty(window, 'speechSynthesis', {
          configurable: true,
          value: prevSpeech,
        });
      } else {
        delete (window as unknown as Record<string, unknown>).speechSynthesis;
      }
      envSpy.mockRestore();
      clientSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });
});
