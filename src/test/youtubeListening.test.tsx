import type { SupabaseClient } from '@supabase/supabase-js';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListeningStudio } from '../components/listening/ListeningStudio';
import { YouTubeClipPlayer } from '../components/listening/YouTubeClipPlayer';
import * as envModule from '../config/env';
import { DEDICATED_ENGLISH_CHANNELS } from '../data/dedicatedEnglishChannels';
import { SEEDED_YOUTUBE_SOURCES } from '../data/seededYouTubeClips';
import { mockDb } from '../lib/mockDb';
import * as supabaseModule from '../lib/supabase';
import { MockLLMAdapter } from '../services/adapters/llmAdapter';
import {
  MockYouTubeTranscriptProvider,
  ThirdPartyTranscriptApiProvider,
} from '../services/adapters/youtubeAdapter';
import {
  buildSubtitleFreeYouTubeEmbedUrl,
  extractReductionWindows,
  MAX_CLIP_SEC,
  MIN_CLIP_SEC,
  YouTubePipelineService,
} from '../services/youtubePipelineService';
import { estimateSyllablesPerMinute } from '../domain/cefr';
import { AppProvider } from '../state/AppContext';

describe('Sprint 5 — YouTube Listening Pipeline & Subtitle-Free Studio', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  it('strictly enforces 45-90s sentence-aligned slicing and rejects short transcripts', () => {
    const pipeline = new YouTubePipelineService(
      new MockYouTubeTranscriptProvider(),
      new MockLLMAdapter(),
    );

    const tooShort = [
      { text: 'Hello everyone.', startSec: 0, durationSec: 12 },
      { text: 'Quick tip done.', startSec: 12, durationSec: 14 },
    ];
    expect(pipeline.sliceTranscript(tooShort)).toBeNull();

    for (const source of SEEDED_YOUTUBE_SOURCES) {
      const slice = pipeline.sliceTranscript(source.segments);
      expect(slice).not.toBeNull();
      expect(slice!.durationSec).toBeGreaterThanOrEqual(MIN_CLIP_SEC);
      expect(slice!.durationSec).toBeLessThanOrEqual(MAX_CLIP_SEC);
    }
  });

  it('verifies clip difficulty with BOTH WPM and LLM-style slang/idiom density', async () => {
    const pipeline = new YouTubePipelineService(
      new MockYouTubeTranscriptProvider(),
      new MockLLMAdapter(),
    );

    // Moderate ~115 WPM clip loaded with idioms must still be promoted above B1!
    const slangHeavySlice = {
      startSec: 0,
      endSec: 60,
      durationSec: 60,
      segments: [],
      text: 'Look, we had to bite the bullet and call a spade a spade because cut corners on launch day leaves the team on the fence. Good leaders keep reading the room so small choices hold water down the stretch.',
    };
    const verified = await pipeline.verifyClipDifficulty(slangHeavySlice, {
      youtubeVideoId: 'jNQXAC9IVRw',
      title: 'Idiom heavy clip',
      speakerLabel: 'Host',
      accentRegion: 'north_american',
      topicTags: ['career'],
      cefrHint: 'B1',
    });

    expect(verified.idiomCount).toBeGreaterThanOrEqual(4);
    expect(['C1', 'C2']).toContain(verified.verifiedCefr);
  });

  it('caches generated implicit-meaning questions by normalized SHA-256 hash', async () => {
    const llm = new MockLLMAdapter();
    const pipeline = new YouTubePipelineService(new MockYouTubeTranscriptProvider(), llm);
    const candidates = await pipeline.fetchCandidateVideos('B2', ['technology']);
    const clip = await pipeline.buildClipFromCandidate(candidates[0]);
    expect(clip).not.toBeNull();

    const first = await pipeline.generateQuestions(clip!, 'B2');
    const second = await pipeline.generateQuestions(clip!, 'B2');

    expect(first.fromCache).toBe(false);
    expect(second.fromCache).toBe(true);
    expect(first.data.cacheHash).toBe(second.data.cacheHash);
    expect(llm.callHistory).toHaveLength(1);
    expect(first.data.questions.length).toBeGreaterThanOrEqual(2);
  });

  it('builds sanitized privacy-enhanced YouTube URL with cc_load_policy=0, controls=0, disablekb=1, and origin', () => {
    const url = buildSubtitleFreeYouTubeEmbedUrl('dQw4w9WgXcQ', 12, 74, 'https://app.example.com');
    expect(url).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?');
    expect(url).toContain('cc_load_policy=0');
    expect(url).toContain('controls=0');
    expect(url).toContain('disablekb=1');
    expect(url).toContain('fs=0');
    expect(url).toContain('start=12');
    expect(url).toContain('end=74');
    expect(url).toContain(`origin=${encodeURIComponent('https://app.example.com')}`);
    expect(() => buildSubtitleFreeYouTubeEmbedUrl('bad/id?x=1', 0, 60)).toThrow();
  });

  it('sets strict-origin-when-cross-origin referrerPolicy on live YouTube iframe', () => {
    render(
      <YouTubeClipPlayer
        videoId="dQw4w9WgXcQ"
        title="Live clip check"
        startSec={10}
        endSec={70}
        speakerLabel="Speaker"
        accentRegion="international"
        offlineMode={false}
      />,
    );
    const iframe = screen.getByTitle('Live clip check');
    expect(iframe).toHaveAttribute('referrerPolicy', 'strict-origin-when-cross-origin');
  });

  it('deduplicates concurrent live ingest requests and allows fresh calls after resolution', async () => {
    const fakeSupabase = {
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

    let resolveFetch!: (res: Response) => void;
    const makePayload = (id: string) => ({
      clip: {
        id,
        youtubeVideoId: 'M7lc1UVf-VE',
        title: 'Clip',
        speakerLabel: 'Speaker',
        accentRegion: 'international',
        startSec: 10,
        endSec: 70,
        durationSec: 60,
        transcriptText: 'Transcript text',
        transcriptSegments: [],
        transcriptSource: 'third_party_api',
        wpm: 140,
        slangDensityScore: 0.1,
        idiomCount: 0,
        verifiedCefr: 'B2',
        topicTags: ['technology'],
        contentHash: 'hash',
      },
      questionSet: {
        id: `q-${id}`,
        clipId: id,
        targetCefr: 'B2',
        cacheHash: 'qhash',
        questions: [],
        summaryPrompt: 'Summarize.',
        modelUsed: 'mock-fast',
      },
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(makePayload('c2')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    try {
      const provider = new ThirdPartyTranscriptApiProvider();
      const p1 = provider.ingestLiveClip({ interest: 'technology', targetCefr: 'B2' });
      const p2 = provider.ingestLiveClip({ interest: 'technology', targetCefr: 'B2' });
      await new Promise((r) => setTimeout(r, 0));
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      resolveFetch(
        new Response(JSON.stringify(makePayload('c1')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1.clip.id).toBe('c1');
      expect(r2.clip.id).toBe('c1');

      const r3 = await provider.ingestLiveClip({ interest: 'technology', targetCefr: 'B2' });
      expect(r3.clip.id).toBe('c2');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    } finally {
      envSpy.mockRestore();
      clientSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });

  it('estimates SPM and extracts 3-8s Window on Speech reduction segments', () => {
    const spm = estimateSyllablesPerMinute(
      'We have to ship a lot of clean improvements before the weekend starts.',
      20,
    );
    expect(spm).toBeGreaterThanOrEqual(60);

    const windows = extractReductionWindows(
      [
        {
          text: 'We have a lot of engineers going to ship Friday.',
          startSec: 12,
          durationSec: 5,
        },
        { text: 'Would you like to test it early?', startSec: 18, durationSec: 6 },
      ],
      10,
    );
    expect(windows.length).toBeGreaterThanOrEqual(1);
    for (const win of windows) {
      expect(win.endSec - win.startSec).toBeGreaterThanOrEqual(3);
      expect(win.endSec - win.startSec).toBeLessThanOrEqual(8);
    }
  });

  it('keeps transcript hidden inside ListeningStudio until submit, then unlocks Step 6 micro-decoding', async () => {
    mockDb.ensureDemoUser('Amine');
    const user = userEvent.setup();

    render(
      <AppProvider>
        <ListeningStudio />
      </AppProvider>,
    );

    expect(await screen.findByText(/subtitles locked off/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/10s topic prediction/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^reveal transcript$/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /submit answers & reveal transcript/i }));
    const revealBtn = await screen.findByRole('button', { name: /^reveal transcript$/i });
    await user.click(revealBtn);
    expect(screen.getByText(/hide transcript/i)).toBeInTheDocument();

    const decodeBtn = await screen.findByRole('button', { name: /decode connected speech/i });
    await user.click(decodeBtn);
    expect(screen.getByText(/step 6 · 3–8s window on speech/i)).toBeInTheDocument();
  });

  it('provides 12 unique verified dedicated English-learning channels covering A1-C2 and multiple accents', () => {
    expect(DEDICATED_ENGLISH_CHANNELS).toHaveLength(12);
    const ids = new Set(DEDICATED_ENGLISH_CHANNELS.map((ch) => ch.channelId));
    expect(ids.size).toBe(12);
    for (const ch of DEDICATED_ENGLISH_CHANNELS) {
      expect(ch.channelId).toMatch(/^UC[A-Za-z0-9_-]{22}$/);
    }
    const levels = new Set(DEDICATED_ENGLISH_CHANNELS.map((ch) => ch.baseCefrHint));
    expect(levels).toEqual(new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']));
    const accents = new Set(DEDICATED_ENGLISH_CHANNELS.map((ch) => ch.accentRegion));
    expect(accents.size).toBeGreaterThanOrEqual(4);
  });

  it('renders dedicated English channel selector pills inside ListeningStudio', async () => {
    mockDb.ensureDemoUser('Amine');
    const user = userEvent.setup();

    render(
      <AppProvider>
        <ListeningStudio />
      </AppProvider>,
    );

    expect(await screen.findByRole('button', { name: /auto · .* track/i })).toBeInTheDocument();
    const bbcBtn = await screen.findByRole('button', { name: /bbc learning english/i });
    expect(bbcBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(bbcBtn);
    expect(bbcBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('forwards channel_ids when ThirdPartyTranscriptApiProvider.ingestLiveClip receives channelIds', async () => {
    const fakeSupabase = {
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
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          clip: {
            id: 'c-bbc',
            youtubeVideoId: 'M7lc1UVf-VE',
            title: 'BBC Lesson',
            speakerLabel: 'BBC Learning English',
            accentRegion: 'british',
            startSec: 10,
            endSec: 70,
            durationSec: 60,
            transcriptText: 'Transcript',
            transcriptSegments: [],
            transcriptSource: 'third_party_api',
            wpm: 140,
            slangDensityScore: 0.1,
            idiomCount: 0,
            verifiedCefr: 'B1',
            topicTags: ['listening'],
            contentHash: 'hash-bbc',
          },
          questionSet: {
            id: 'q-bbc',
            clipId: 'c-bbc',
            targetCefr: 'B1',
            cacheHash: 'qhash-bbc',
            questions: [],
            summaryPrompt: 'Summarize.',
            modelUsed: 'mock-fast',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    try {
      const provider = new ThirdPartyTranscriptApiProvider();
      await provider.ingestLiveClip({
        channelIds: ['UCHaHD477h-FeBbVh9Sh7syA'],
        targetCefr: 'B1',
      });
      const callInit = fetchSpy.mock.calls[0]?.[1];
      const parsedBody = JSON.parse(String(callInit?.body ?? '{}')) as Record<string, unknown>;
      expect(parsedBody.channel_ids).toEqual(['UCHaHD477h-FeBbVh9Sh7syA']);
      expect(parsedBody.target_cefr).toBe('B1');
    } finally {
      envSpy.mockRestore();
      clientSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });
});
