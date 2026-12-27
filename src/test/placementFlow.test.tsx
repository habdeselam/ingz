import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { PlacementFlow } from '../components/placement/PlacementFlow';
import { PAUSE_EVENT_THRESHOLD_MS } from '../domain/audio';
import { mockDb } from '../lib/mockDb';
import { extractPauseEvents, PAUSE_THRESHOLD_MS } from '../services/adapters/sttAdapter';
import { AppProvider } from '../state/AppContext';

describe('Round 4 — PlacementFlow component parity & aligned 800ms pause contract', () => {
  beforeEach(() => {
    mockDb.reset();
    mockDb.ensureDemoUser('Amine');
  });

  it('aligns STT pause threshold at 800ms (750ms ignored, 850ms flagged)', () => {
    expect(PAUSE_THRESHOLD_MS).toBe(PAUSE_EVENT_THRESHOLD_MS);
    expect(PAUSE_EVENT_THRESHOLD_MS).toBe(800);

    const noPause = extractPauseEvents([
      { word: 'first', startMs: 0, endMs: 300, isFiller: false },
      { word: 'second', startMs: 1050, endMs: 1400, isFiller: false }, // 750ms gap
    ]);
    expect(noPause).toHaveLength(0);

    const withPause = extractPauseEvents([
      { word: 'first', startMs: 0, endMs: 300, isFiller: false },
      { word: 'second', startMs: 1150, endMs: 1500, isFiller: false }, // 850ms gap
    ]);
    expect(withPause).toHaveLength(1);
    expect(withPause[0].durationMs).toBe(850);
  });

  it('renders YouTubeClipPlayer with hidden subtitles, AudioRecorder, and explicit text fallback', async () => {
    const user = userEvent.setup();

    render(
      <AppProvider>
        <PlacementFlow />
      </AppProvider>,
    );

    // Stage 0: Listening renders subtitle-free YouTubeClipPlayer with no transcript visible
    expect(await screen.findByText(/subtitles locked off/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^reveal transcript$/i })).not.toBeInTheDocument();

    // Advance to Stage 1: Speaking renders AudioRecorder and supports "Type response instead"
    await user.click(screen.getByRole('button', { name: /continue to speaking/i }));
    expect(await screen.findByRole('button', { name: /start recording/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /type response instead/i }));
    await user.type(
      screen.getByLabelText(/spoken response transcript/i),
      'I finished a mobile app and cut one complex feature to ship cleanly.',
    );

    // Advance to Stage 2: Thinking renders countdown AudioRecorders and text fallback toggle
    await user.click(screen.getByRole('button', { name: /continue to thinking/i }));
    expect(await screen.findAllByRole('button', { name: /start recording/i })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: /type response instead/i }));

    // Advance to Stage 3: Writing and submit placement
    await user.click(screen.getByRole('button', { name: /continue to writing/i }));
    await user.type(
      screen.getByLabelText(/placement writing draft/i),
      'Shipping on Friday depends on fixing the authentication redirect.',
    );
    await user.click(screen.getByRole('button', { name: /grade placement test/i }));

    expect(await screen.findByText(/initial cefr levels assigned/i)).toBeInTheDocument();
  });
});
