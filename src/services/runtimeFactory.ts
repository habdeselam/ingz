import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient, isOfflineMockMode } from '../lib/supabase';
import { RuntimeConfigError } from '../repositories/errors';
import { MockCoachRepository } from '../repositories/mockCoachRepository';
import { SupabaseCoachRepository } from '../repositories/supabaseCoachRepository';
import type { CoachRepository } from '../repositories/types';
import {
  DeterministicLocalEmbeddingAdapter,
  EdgeFunctionEmbeddingAdapter,
  type EmbeddingAdapter,
} from './adapters/embeddingAdapter';
import { EdgeFunctionLLMAdapter, MockLLMAdapter, type LLMAdapter } from './adapters/llmAdapter';
import { EdgeFunctionSTTAdapter, MockSTTAdapter, type STTAdapter } from './adapters/sttAdapter';
import { CachedEdgeTTSAdapter, MockTTSAdapter, type TTSAdapter } from './adapters/ttsAdapter';
import {
  MockYouTubeTranscriptProvider,
  ThirdPartyTranscriptApiProvider,
  type TranscriptProvider,
} from './adapters/youtubeAdapter';
import { AdaptiveEngineService } from './adaptiveEngineService';
import { AIGradingService } from './aiGradingService';
import { YouTubePipelineService } from './youtubePipelineService';

export interface RuntimeServicesConfig {
  useMocks: boolean;
  supabaseClient: SupabaseClient | null;
}

export interface RuntimeServices {
  readonly mode: 'mock' | 'live';
  readonly useMocks: boolean;
  readonly supabaseClient: SupabaseClient | null;
  readonly repository: CoachRepository;
  readonly llm: LLMAdapter;
  readonly stt: STTAdapter;
  readonly tts: TTSAdapter;
  readonly embeddings: EmbeddingAdapter;
  readonly transcriptProvider: TranscriptProvider;
  readonly grading: AIGradingService;
  readonly youtube: YouTubePipelineService;
  readonly adaptive: AdaptiveEngineService;
}

/**
 * Central Runtime Adapter & Repository Factory.
 * - `useMocks: true`  -> returns MockCoachRepository + offline mock adapters.
 * - `useMocks: false` -> returns SupabaseCoachRepository + Edge Function adapters.
 *   Fail-closed: throws RuntimeConfigError if supabaseClient is null instead of
 *   silently falling back to mock data.
 */
export function createRuntimeServices(config: RuntimeServicesConfig): RuntimeServices {
  if (config.useMocks) {
    const repository = new MockCoachRepository();
    const llm = new MockLLMAdapter();
    const stt = new MockSTTAdapter();
    const tts = new MockTTSAdapter();
    const embeddings = new DeterministicLocalEmbeddingAdapter();
    const transcriptProvider = new MockYouTubeTranscriptProvider();
    const grading = new AIGradingService(llm, tts, repository);
    const youtube = new YouTubePipelineService(transcriptProvider, llm, repository);
    const adaptive = new AdaptiveEngineService({
      repository,
      embeddings,
      youtube,
      grading,
    });

    return {
      mode: 'mock',
      useMocks: true,
      supabaseClient: config.supabaseClient,
      repository,
      llm,
      stt,
      tts,
      embeddings,
      transcriptProvider,
      grading,
      youtube,
      adaptive,
    };
  }

  if (!config.supabaseClient) {
    throw new RuntimeConfigError(
      'Live mode (VITE_USE_MOCKS=false) requires an initialized Supabase client. Refusing to fall back silently to mockDb.',
    );
  }

  const repository = new SupabaseCoachRepository(config.supabaseClient);
  const llm = new EdgeFunctionLLMAdapter();
  const stt = new EdgeFunctionSTTAdapter();
  const tts = new CachedEdgeTTSAdapter();
  const embeddings = new EdgeFunctionEmbeddingAdapter();
  const transcriptProvider = new ThirdPartyTranscriptApiProvider();
  const grading = new AIGradingService(llm, tts, repository);
  const youtube = new YouTubePipelineService(transcriptProvider, llm, repository);
  const adaptive = new AdaptiveEngineService({
    repository,
    embeddings,
    youtube,
    grading,
  });

  return {
    mode: 'live',
    useMocks: false,
    supabaseClient: config.supabaseClient,
    repository,
    llm,
    stt,
    tts,
    embeddings,
    transcriptProvider,
    grading,
    youtube,
    adaptive,
  };
}

let cachedRuntime: RuntimeServices | null = null;

export function getRuntimeServices(): RuntimeServices {
  if (!cachedRuntime) {
    cachedRuntime = createRuntimeServices({
      useMocks: isOfflineMockMode(),
      supabaseClient: getSupabaseClient(),
    });
  }
  return cachedRuntime;
}

export function resetRuntimeServicesForTests(): void {
  cachedRuntime = null;
}
