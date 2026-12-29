import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { SpeakingThinkingStudio } from '../components/practice/SpeakingThinkingStudio';
import { classifyPauseLocation, computeFluencyMetrics } from '../domain/fluency';
import { analyzeEnergyFrames } from '../lib/audioVad';
import { mockDb } from '../lib/mockDb';
import { AppProvider } from '../state/AppContext';

describe('Rank #1 — 250ms VAD Fluency Engine, Micro-4/3/2 & 2-Stage Shadowing', () => {
  beforeEach(() => {
    mockDb.reset();
    mockDb.ensureDemoUser('Amine');
  });

  it('detects voice onset and >=250ms silent pauses via pure RMS VAD frames', () => {
    const frames = [
      { timeMs: 0, rms: 0.004 },
      { timeMs: 100, rms: 0.005 },
      { timeMs: 320, rms: 0.09 }, // voice onset
      { timeMs: 600, rms: 0.08 },
      { timeMs: 700, rms: 0.002 }, // short 150ms silence -> ignored
      { timeMs: 850, rms: 0.07 },
      { timeMs: 1000, rms: 0.003 }, // 400ms silence -> flagged
      { timeMs: 1400, rms: 0.09 },
    ];

    const res = analyzeEnergyFrames(frames, { rmsThreshold: 0.018, minPauseMs: 250 });
    expect(res.voiceOnsetMs).toBe(320);
    expect(res.pauses).toHaveLength(1);
    expect(res.pauses[0].durationMs).toBe(400);
    expect(res.pauses[0].source).toBe('vad');
  });

  it('classifies mid-clause vs end-clause pauses and computes SPM, AR, MLR, and PTR', () => {
    expect(classifyPauseLocation('remote', 'work')).toBe('mid_clause');
    expect(classifyPauseLocation('focus.', 'However')).toBe('end_clause');
    expect(classifyPauseLocation('fast,', 'because')).toBe('end_clause');

    const metrics = computeFluencyMetrics({
      transcriptText: 'Remote work gives engineers freedom to focus. However, alignment matters.',
      durationMs: 10_000,
      fillerCount: 1,
      pauseEvents: [
        {
          startMs: 1500,
          endMs: 1950,
          durationMs: 450,
          beforeWord: 'gives',
          afterWord: 'engineers',
        },
        {
          startMs: 4000,
          endMs: 4700,
          durationMs: 700,
          beforeWord: 'focus.',
          afterWord: 'However,',
        },
      ],
    });

    expect(metrics.midClausePauseCount).toBe(1);
    expect(metrics.endClausePauseCount).toBe(1);
    expect(metrics.speechRateSpm).toBeGreaterThan(0);
    expect(metrics.articulationRateSpm).toBeGreaterThan(metrics.speechRateSpm);
    expect(metrics.phonationTimeRatio).toBeGreaterThan(0);
    expect(metrics.phonationTimeRatio).toBeLessThan(1);
    expect(metrics.meanLengthOfRun).toBeGreaterThan(1);
  });

  it('runs Micro-4/3/2 uninterrupted across 90s -> 60s -> 45s and reports Round 1 vs Round 3 delta', async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <SpeakingThinkingStudio initialMode="speaking" />
      </AppProvider>,
    );

    await user.click(screen.getByRole('button', { name: /micro-4\/3\/2/i }));
    expect(screen.getByText(/zero mid-drill corrections/i)).toBeInTheDocument();

    for (let round = 0; round < 3; round += 1) {
      const startBtn = await screen.findByRole('button', { name: /start recording/i });
      await user.click(startBtn);
      await user.click(screen.getByRole('button', { name: /stop & analyze/i }));
    }

    expect(await screen.findByText(/compression delta · round 1 vs round 3/i)).toBeInTheDocument();
  });

  it('supports Stage 2 Blind Shadow hiding the rewrite and 45s Unscripted Corrective Retry', async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <SpeakingThinkingStudio initialMode="speaking" />
      </AppProvider>,
    );

    await user.click(screen.getByRole('button', { name: /start recording/i }));
    await user.click(screen.getByRole('button', { name: /stop & analyze/i }));

    expect(await screen.findByText(/natural native rewrite/i)).toBeInTheDocument();
    expect(screen.getByText(/speech rate/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /stage 2 · blind shadow/i }));
    expect(screen.getByText(/text hidden for stage 2 blind prosodic shadow/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start 45s retry/i }));
    expect(screen.getByText(/rewrite hidden — speak from 3 keyword cues/i)).toBeInTheDocument();
  });
});
