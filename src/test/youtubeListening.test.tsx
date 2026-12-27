import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { ListeningStudio } from '../components/listening/ListeningStudio';
import { SEEDED_YOUTUBE_SOURCES } from '../data/seededYouTubeClips';
import { mockDb } from '../lib/mockDb';
import { MockLLMAdapter } from '../services/adapters/llmAdapter';
import { MockYouTubeTranscriptProvider } from '../services/adapters/youtubeAdapter';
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

  it('builds sanitized privacy-enhanced YouTube URL with cc_load_policy=0, controls=0, and disablekb=1', () => {
    const url = buildSubtitleFreeYouTubeEmbedUrl('dQw4w9WgXcQ', 12, 74);
    expect(url).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?');
    expect(url).toContain('cc_load_policy=0');
    expect(url).toContain('controls=0');
    expect(url).toContain('disablekb=1');
    expect(url).toContain('fs=0');
    expect(url).toContain('start=12');
    expect(url).toContain('end=74');
    expect(() => buildSubtitleFreeYouTubeEmbedUrl('bad/id?x=1', 0, 60)).toThrow();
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
});
