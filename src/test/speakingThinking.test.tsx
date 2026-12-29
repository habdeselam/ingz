import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioRecorder } from '../components/audio/AudioRecorder';
import { SpeakingThinkingStudio } from '../components/practice/SpeakingThinkingStudio';
import { mockDb } from '../lib/mockDb';
import { MockLLMAdapter } from '../services/adapters/llmAdapter';
import { countFillers, extractPauseEvents, MockSTTAdapter } from '../services/adapters/sttAdapter';
import { MockTTSAdapter } from '../services/adapters/ttsAdapter';
import { AIGradingService } from '../services/aiGradingService';
import { resolveFavoriteCategoryIds, SPEAKING_CATEGORIES } from '../data/speakingCategories';
import { AppProvider } from '../state/AppContext';

describe('Sprint 3 — Speaking, Thinking, STT, TTS cache & AudioRecorder', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  it('preserves filler words and extracts >= 700ms pause events in STT adapter', async () => {
    const stt = new MockSTTAdapter();
    const res = await stt.transcribe({
      rawTranscriptHint: 'Well, um, I think ... uh, we should ship tomorrow, you know.',
    });

    expect(res.transcriptText).toContain('um,');
    expect(res.transcriptText).toContain('uh,');
    expect(res.fillerCount).toBe(countFillers(res.transcriptText));
    expect(res.fillerCount).toBeGreaterThanOrEqual(3);
    expect(res.pauseEvents.length).toBeGreaterThanOrEqual(1);
    expect(res.pauseEvents.every((p) => p.durationMs >= 250)).toBe(true);

    const synthetic = extractPauseEvents([
      { word: 'hello', startMs: 0, endMs: 300, isFiller: false },
      { word: 'world', startMs: 1200, endMs: 1500, isFiller: false },
    ]);
    expect(synthetic).toHaveLength(1);
    expect(synthetic[0].durationMs).toBe(900);
  });

  it('scores Speaking accent-neutrally without forwarding accent labels to the LLM', async () => {
    const adapter = new MockLLMAdapter();
    const service = new AIGradingService(adapter, new MockTTSAdapter());

    const baseInput = {
      skill: 'speaking' as const,
      sessionType: 'daily' as const,
      prompt: 'Describe a trade-off.',
      transcript: 'We shipped the smaller release first so customers got immediate value.',
      fillerCount: 0,
      pauseEvents: [],
      responseLatencyMs: null,
      targetCefr: 'B2' as const,
    };

    const runA = await service.gradeAttempt({ ...baseInput, accentLabel: 'North African' });
    const runB = await service.gradeAttempt({ ...baseInput, accentLabel: 'British RP' });

    expect(runA.result.rubric.overallScore).toBe(runB.result.rubric.overallScore);
    expect(adapter.callHistory[0].userPrompt).not.toContain('North African');
    expect(adapter.callHistory[1].userPrompt).not.toContain('British RP');
    expect(runA.result.rubric.accentNeutralNote.toLowerCase()).toContain('accent');
  });

  it('caches TTS rewrites by normalized SHA-256 hash on repeat synthesis', async () => {
    const tts = new MockTTSAdapter();
    const service = new AIGradingService(new MockLLMAdapter(), tts);

    const first = await service.synthesizeRewrite('  It depends on the timeline. ');
    const second = await service.synthesizeRewrite('it depends on the   timeline.');

    expect(first.fromCache).toBe(false);
    expect(second.fromCache).toBe(true);
    expect(first.cacheHash).toBe(second.cacheHash);
    expect(tts.synthesisCalls).toBe(1);
  });

  it('captures response latency and completes mock recording inside AudioRecorder', async () => {
    const onComplete = vi.fn();
    const user = userEvent.setup();

    render(<AudioRecorder promptKey="p1" countdownSeconds={20} onComplete={onComplete} />);

    await user.click(screen.getByRole('button', { name: /start recording/i }));
    expect(screen.getByRole('button', { name: /stop & analyze/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /stop & analyze/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    const payload = onComplete.mock.calls[0][0] as {
      responseLatencyMs: number;
      durationMs: number;
    };
    expect(payload.responseLatencyMs).toBeGreaterThanOrEqual(120);
    expect(payload.durationMs).toBeGreaterThanOrEqual(250);
  });

  it('renders SpeakingThinkingStudio, switches modes, and analyzes an output attempt', async () => {
    mockDb.ensureDemoUser('Amine');
    const user = userEvent.setup();

    render(
      <AppProvider>
        <SpeakingThinkingStudio initialMode="speaking" />
      </AppProvider>,
    );

    expect(screen.getByRole('heading', { name: /speaking studio/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /thinking/i }));
    expect(screen.getByRole('heading', { name: /thinking in english drill/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start recording/i }));
    await user.click(screen.getByRole('button', { name: /stop & analyze/i }));

    expect(await screen.findByText(/natural native rewrite/i)).toBeInTheDocument();
    expect(screen.getByText(/accent-neutral rubric/i)).toBeInTheDocument();
  });

  it('ships 12 curated 18-30 speaking categories with 144 unique CEFR-banded prompts and legacy alias mapping', () => {
    expect(SPEAKING_CATEGORIES).toHaveLength(12);
    const seenIds = new Set<string>();
    const seenPrompts = new Set<string>();

    for (const category of SPEAKING_CATEGORIES) {
      expect(category.prompts).toHaveLength(12);
      const counts = { foundation: 0, fluency: 0, mastery: 0 };
      for (const item of category.prompts) {
        expect(seenIds.has(item.id)).toBe(false);
        expect(seenPrompts.has(item.prompt.toLowerCase())).toBe(false);
        seenIds.add(item.id);
        seenPrompts.add(item.prompt.toLowerCase());
        expect(item.talkingPoints).toHaveLength(3);
        expect(item.talkingPoints.every((cue) => cue.trim().length > 0)).toBe(true);
        counts[item.cefrBand] += 1;
      }
      expect(counts).toEqual({ foundation: 4, fluency: 4, mastery: 4 });
    }

    expect(
      resolveFavoriteCategoryIds([
        'football',
        'technology',
        'entrepreneurship',
        'psychology',
        'cinema',
        'career',
      ]),
    ).toEqual([
      'football_sports',
      'tech_ai',
      'business_startups',
      'personal_growth',
      'cinema_music',
      'career_study',
    ]);
  });

  it('switches speaking categories, advances prompts, toggles favorites, and asks about a custom focus topic', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine', ['technology']);
    const user = userEvent.setup();

    render(
      <AppProvider>
        <SpeakingThinkingStudio initialMode="speaking" />
      </AppProvider>,
    );

    await user.click(screen.getByRole('button', { name: /football & sports/i }));
    const firstHeading = screen.getByRole('heading', { level: 2 }).textContent;
    expect(firstHeading).toMatch(/real madrid/i);
    expect(screen.getByRole('list', { name: /talking cues/i }).children).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: /next prompt/i }));
    const secondHeading = screen.getByRole('heading', { level: 2 }).textContent;
    expect(secondHeading).not.toBe(firstHeading);

    await user.click(screen.getByRole('button', { name: /finance & money/i }));
    const financeHeading = screen.getByRole('heading', { level: 2 }).textContent;
    expect(financeHeading).not.toBe(firstHeading);
    expect(financeHeading).not.toBe(secondHeading);

    await user.click(screen.getByRole('button', { name: /save favorite/i }));
    expect(await screen.findByRole('button', { name: /saved favorite/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(mockDb.getProfile(profile.id)?.interests).toContain('finance_investing');

    await user.click(screen.getByRole('button', { name: /football & sports/i }));
    await user.type(
      screen.getByLabelText(/specific topic focus/i),
      "yesterday's match of Real Madrid",
    );
    await user.click(screen.getByRole('button', { name: /ask about this/i }));

    expect(await screen.findByText(/ai tailored/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/real madrid/i);
    expect(screen.getByRole('list', { name: /talking cues/i }).children).toHaveLength(3);
  });
});
