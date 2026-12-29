import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { SpeakingThinkingStudio } from '../components/practice/SpeakingThinkingStudio';
import { TRILINGUAL_TRAPS } from '../data/trilingualTraps';
import {
  buildInterleavedBurst,
  computeAdaptiveTimerSec,
  computeLatencyStats,
} from '../domain/thinkingMetrics';
import { mockDb } from '../lib/mockDb';
import { AppProvider } from '../state/AppContext';

describe('Rank #5 — Trilingual Maghrebi Interference Engine, Latency CV & Adaptive p75 Timers', () => {
  beforeEach(() => {
    mockDb.reset();
    mockDb.ensureDemoUser('Amine');
  });

  it('distinguishes direct L2 access (low CV) from translating faster (high CV)', () => {
    const direct = computeLatencyStats([1200, 1400, 1100, 1300, 1000, 1200, 1100, 1200]);
    const translating = computeLatencyStats([1100, 2400, 900, 2700, 1000, 2200, 1200, 2500]);

    expect(direct.cv).toBeLessThan(0.2);
    expect(direct.accessBand).toBe('direct_l2');
    expect(translating.cv).toBeGreaterThan(0.35);
    expect(translating.accessBand).toBe('translation_detour');
  });

  it('anchors adaptive timers to p75 latency (8s-22s) and steps down 10% at >=80% accuracy', () => {
    expect(computeAdaptiveTimerSec(2000, 0.5)).toBe(8); // never punitive 2-3s timer
    expect(computeAdaptiveTimerSec(10_000, 0.9, 14)).toBe(13); // 14 * 0.9 = 12.6 -> 13
    expect(computeAdaptiveTimerSec(30_000, 0.5)).toBe(22);
  });

  it('interleaves contrasting engines for B1+ and groups for A1/A2', () => {
    const b1Burst = buildInterleavedBurst(TRILINGUAL_TRAPS, 6, 'B1');
    expect(b1Burst).toHaveLength(6);
    expect(b1Burst[0].sourceEngine).not.toBe(b1Burst[1].sourceEngine);

    const a2Burst = buildInterleavedBurst(TRILINGUAL_TRAPS, 4, 'A2');
    expect(a2Burst).toHaveLength(4);
    expect(a2Burst[0].sourceEngine).toBe(a2Burst[1].sourceEngine);
  });

  it('renders uncued Trilingual Burst (zero MCQ) and surfaces post-burst CV + contrastive micro-repair', async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <SpeakingThinkingStudio initialMode="thinking" />
      </AppProvider>,
    );

    await user.click(screen.getByRole('button', { name: /trilingual burst/i }));
    expect(screen.getByText(/uncued production · zero mcq/i)).toBeInTheDocument();

    for (let i = 0; i < 6; i += 1) {
      const input = screen.getByLabelText(/uncued english response/i);
      await user.type(input, i === 0 ? 'I am in the station' : 'A bridge is over the river');
      await user.click(
        screen.getByRole('button', { name: i === 5 ? /finish burst/i : /next cue/i }),
      );
    }

    expect(await screen.findByText(/post-burst reflex summary/i)).toBeInTheDocument();
    expect(screen.getByText(/latency cv/i)).toBeInTheDocument();
    expect(screen.getByText(/contrastive micro-repair/i)).toBeInTheDocument();
  });
});
