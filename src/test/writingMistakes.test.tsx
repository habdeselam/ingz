import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { WritingStudio } from '../components/writing/WritingStudio';
import { computeWordDiff, summarizeDiffStats } from '../domain/diff';
import { mockDb } from '../lib/mockDb';
import { AdaptiveEngineService } from '../services/adaptiveEngineService';
import { detectL1TransfersInText } from '../services/adapters/llmAdapter';
import { AppProvider } from '../state/AppContext';

describe('Sprint 4 — Writing Studio, Diff Engine & Mistake Memory', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  it('computes accurate LCS word diffs across removals, additions, and matches', () => {
    const tokens = computeWordDiff(
      'It depends of the timeline',
      'It depends on the timeline today',
    );
    const stats = summarizeDiffStats(tokens);
    expect(stats.removed).toBe(1);
    expect(stats.added).toBe(2);
    expect(stats.unchanged).toBe(4);
    expect(tokens.some((t) => t.type === 'removed' && t.value === 'of')).toBe(true);
    expect(tokens.some((t) => t.type === 'added' && t.value === 'on')).toBe(true);
  });

  it('detects French, Arabic, and Darja direct L1 transfer patterns', () => {
    const res = detectL1TransfersInText(
      'I am agree to explain me why it depends of this since three years and open the light.',
    );
    const transfers = res.mistakes.map((m) => m.l1Transfer);
    expect(transfers).toContain('french');
    expect(transfers).toContain('arabic');
    expect(transfers).toContain('darja');
    expect(res.rewritten).toContain('depends on');
    expect(res.rewritten).toContain('for three years');
    expect(res.rewritten).toContain('turn on the light');
  });

  it('transitions mistake mastery active -> improving -> resolved and regresses on recurrence', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    const engine = new AdaptiveEngineService();

    const sampleMistake = {
      patternCode: 'prep_depend_of',
      skill: 'writing' as const,
      category: 'preposition_transfer',
      label: "Use 'depend on'",
      l1Transfer: 'french' as const,
      badExample: 'depends of',
      goodExample: 'depends on',
      explanation: "French 'dépendre de' transfer.",
    };

    await engine.recordMistakes(profile.id, 'writing', [sampleMistake]);
    let item = mockDb.getMistakePatterns(profile.id)[0];
    expect(item.masteryStatus).toBe('active');
    expect(item.occurrences).toBe(1);

    await engine.recordCleanAttempt(profile.id, 'writing', ['prep_depend_of']);
    await engine.recordCleanAttempt(profile.id, 'writing', ['prep_depend_of']);
    item = mockDb.getMistakePatterns(profile.id)[0];
    expect(item.masteryStatus).toBe('improving');
    expect(item.cleanStreak).toBe(2);

    await engine.recordCleanAttempt(profile.id, 'writing', ['prep_depend_of']);
    await engine.recordCleanAttempt(profile.id, 'writing', ['prep_depend_of']);
    item = mockDb.getMistakePatterns(profile.id)[0];
    expect(item.masteryStatus).toBe('resolved');
    expect(item.resolvedAt).not.toBeNull();

    // Recurrence resets cleanStreak and reverts status back to active
    await engine.recordMistakes(profile.id, 'writing', [sampleMistake]);
    item = mockDb.getMistakePatterns(profile.id)[0];
    expect(item.masteryStatus).toBe('active');
    expect(item.occurrences).toBe(2);
    expect(item.cleanStreak).toBe(0);
    expect(item.resolvedAt).toBeNull();
  });

  it('splits Focused Repair Diff (3 cap) from Tone Upgrades, gates score behind Blind Rewrite, and re-elicits pinned chunks in 3-8 days', async () => {
    const { profile } = mockDb.ensureDemoUser('Amine');
    const user = userEvent.setup();

    render(
      <AppProvider>
        <WritingStudio />
      </AppProvider>,
    );

    await user.click(screen.getByRole('button', { name: /analyze & compare tones/i }));
    expect(await screen.findByText(/focused repair diff \(3 \/ 3 cap\)/i)).toBeInTheDocument();
    expect(screen.getByText(/cefr score locked/i)).toBeInTheDocument();

    // Switch to Tone Upgrades tab, pin chunk, switch tones
    await user.click(screen.getByRole('tab', { name: /tone upgrades/i }));
    const profBtn = screen.getByRole('button', { name: /^professional$/i });
    await user.click(profBtn);
    expect(profBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/from my perspective/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /pin chunk/i }));
    expect(await screen.findByText(/pinned for 3–8d reuse/i)).toBeInTheDocument();

    const conciseBtn = screen.getByRole('button', { name: /^concise$/i });
    await user.click(conciseBtn);
    expect(conciseBtn).toHaveAttribute('aria-pressed', 'true');

    // Blind micro-rewrite gate unlocks CEFR score
    await user.click(screen.getByRole('button', { name: /lock it in/i }));
    expect(screen.getByText(/diff hidden — rewrite from memory/i)).toBeInTheDocument();
    await user.type(
      screen.getByLabelText(/blind micro-rewrite/i),
      'I agree with the team. I have worked here for three years and the release depends on our final QA information.',
    );
    await user.click(screen.getByRole('button', { name: /submit & unlock cefr score/i }));
    expect(await screen.findByText(/score unlocked/i)).toBeInTheDocument();

    // Fast-forward pinned chunk into the 3-8 day window and verify zero-flashcard re-elicitation
    const saved = mockDb.getActiveChunks(profile.id)[0];
    expect(saved).toBeDefined();
    mockDb.upsertActiveChunk({
      ...saved,
      eligibleAfter: new Date(Date.now() - 3600_000).toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    const engine = new AdaptiveEngineService();
    const plan = await engine.buildDailySession(profile.id, { dayIndex: 1 });
    const writingItem = plan.items.find((i) => i.skill === 'writing');
    expect(writingItem?.promptText).toContain(saved.chunkText);
    expect(mockDb.getActiveChunks(profile.id)[0].status).toBe('re_elicited');
  });
});
