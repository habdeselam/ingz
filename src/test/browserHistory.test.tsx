import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { mockDb } from '../lib/mockDb';
import {
  buildAppPath,
  buildPlacementStepPath,
  getDocumentTitle,
  isSupabaseAuthHash,
  parseAppLocation,
  parsePlacementStep,
} from '../lib/routing';

function stepHistoryBack() {
  act(() => {
    window.history.back();
  });
}

function stepHistoryForward() {
  act(() => {
    window.history.forward();
  });
}

describe('Browser History Routing', () => {
  beforeEach(() => {
    mockDb.reset();
    window.history.replaceState(null, '', '/');
  });

  it('parses and builds clean routes, placement steps, titles, and Supabase auth hashes', () => {
    expect(parseAppLocation('/')).toEqual({ route: 'dashboard', practiceTab: 'speaking' });
    expect(parseAppLocation('/dashboard/')).toEqual({
      route: 'dashboard',
      practiceTab: 'speaking',
    });
    expect(parseAppLocation('/practice')).toEqual({ route: 'practice', practiceTab: 'speaking' });
    expect(parseAppLocation('/practice/writing')).toEqual({
      route: 'practice',
      practiceTab: 'writing',
    });
    expect(parseAppLocation('/practice/listening/')).toEqual({
      route: 'practice',
      practiceTab: 'listening',
    });
    expect(parseAppLocation('/weaknesses')).toEqual({
      route: 'weaknesses',
      practiceTab: 'speaking',
    });
    expect(parseAppLocation('/profile')).toEqual({ route: 'profile', practiceTab: 'speaking' });
    expect(parseAppLocation('/placement')).toEqual({
      route: 'placement',
      practiceTab: 'speaking',
    });
    expect(parseAppLocation('/unknown/route')).toEqual({
      route: 'dashboard',
      practiceTab: 'speaking',
    });

    expect(buildAppPath('dashboard', 'speaking')).toBe('/');
    expect(buildAppPath('practice', 'writing')).toBe('/practice/writing');
    expect(buildAppPath('weaknesses', 'speaking')).toBe('/weaknesses');
    expect(buildAppPath('profile', 'speaking')).toBe('/profile');
    expect(buildAppPath('placement', 'speaking')).toBe('/placement');

    expect(parsePlacementStep('')).toBe(0);
    expect(parsePlacementStep('?step=speaking')).toBe(1);
    expect(parsePlacementStep('?step=thinking')).toBe(2);
    expect(parsePlacementStep('?step=writing')).toBe(3);
    expect(parsePlacementStep('?step=results')).toBe(4);
    expect(parsePlacementStep('?step=invalid')).toBe(0);

    expect(buildPlacementStepPath(0)).toBe('/placement');
    expect(buildPlacementStepPath(1)).toBe('/placement?step=speaking');
    expect(buildPlacementStepPath(2)).toBe('/placement?step=thinking');
    expect(buildPlacementStepPath(3)).toBe('/placement?step=writing');
    expect(buildPlacementStepPath(4)).toBe('/placement?step=results');

    expect(getDocumentTitle(false, 'weaknesses', 'writing')).toBe(
      'Cadence — AI English Output Coach',
    );
    expect(getDocumentTitle(true, 'dashboard', 'speaking')).toBe('Cadence — Dashboard');
    expect(getDocumentTitle(true, 'practice', 'listening')).toBe('Cadence — Listening Studio');
    expect(getDocumentTitle(true, 'weaknesses', 'speaking')).toBe('Cadence — Weaknesses');
    expect(getDocumentTitle(true, 'profile', 'speaking')).toBe('Cadence — Profile');
    expect(getDocumentTitle(true, 'placement', 'speaking')).toBe('Cadence — Placement');

    expect(isSupabaseAuthHash('#transfers')).toBe(false);
    expect(isSupabaseAuthHash('#studios')).toBe(false);
    expect(isSupabaseAuthHash('#access_token=abc&type=magiclink')).toBe(true);
    expect(isSupabaseAuthHash('#error=access_denied&error_code=otp_expired')).toBe(true);
  });

  it('syncs sign-in hash clearing and supports browser Back/Forward across routes and studio tabs', async () => {
    window.history.replaceState(null, '', '/#transfers');
    const user = userEvent.setup();

    render(<App />);

    await user.click(await screen.findByRole('button', { name: /enter studio/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
      expect(window.location.hash).toBe('');
    });
    expect(await screen.findByText(/today's training floor/i)).toBeInTheDocument();

    // Open Writing studio card -> /practice/writing
    await user.click(screen.getByRole('button', { name: /writing studio/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/practice/writing'));
    expect(await screen.findByRole('heading', { name: /writing studio/i })).toBeInTheDocument();

    // Switch to Listening tab -> /practice/listening
    await user.click(screen.getByRole('button', { name: /^listening$/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/practice/listening'));
    expect(await screen.findByRole('heading', { name: /listening studio/i })).toBeInTheDocument();

    // Navigate to Weaknesses -> /weaknesses
    await user.click(screen.getAllByRole('button', { name: /^weaknesses$/i })[0]);
    await waitFor(() => expect(window.location.pathname).toBe('/weaknesses'));
    expect(
      await screen.findByRole('heading', { name: /drill my weaknesses/i }),
    ).toBeInTheDocument();

    // Navigate to Profile -> /profile
    await user.click(screen.getAllByRole('button', { name: /^profile$/i })[0]);
    await waitFor(() => expect(window.location.pathname).toBe('/profile'));
    expect(await screen.findByRole('heading', { name: /learner/i })).toBeInTheDocument();

    // Step Back: /profile -> /weaknesses
    stepHistoryBack();
    await waitFor(() => expect(window.location.pathname).toBe('/weaknesses'));
    expect(
      await screen.findByRole('heading', { name: /drill my weaknesses/i }),
    ).toBeInTheDocument();

    // Step Back: /weaknesses -> /practice/listening
    stepHistoryBack();
    await waitFor(() => expect(window.location.pathname).toBe('/practice/listening'));
    expect(await screen.findByRole('heading', { name: /listening studio/i })).toBeInTheDocument();

    // Step Back: /practice/listening -> /practice/writing
    stepHistoryBack();
    await waitFor(() => expect(window.location.pathname).toBe('/practice/writing'));
    expect(await screen.findByRole('heading', { name: /writing studio/i })).toBeInTheDocument();

    // Step Back: /practice/writing -> / (Dashboard)
    stepHistoryBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(await screen.findByText(/today's training floor/i)).toBeInTheDocument();

    // Step Forward: / -> /practice/writing
    stepHistoryForward();
    await waitFor(() => expect(window.location.pathname).toBe('/practice/writing'));
    expect(await screen.findByRole('heading', { name: /writing studio/i })).toBeInTheDocument();
  });

  it('syncs Speaking <-> Thinking mode switching with browser Back', async () => {
    mockDb.ensureDemoUser('Amine');
    window.history.replaceState(null, '', '/practice/speaking');
    const user = userEvent.setup();

    render(<App />);

    expect(await screen.findByRole('heading', { name: /speaking studio/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^thinking$/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/practice/thinking'));
    expect(
      await screen.findByRole('heading', { name: /thinking in english drill/i }),
    ).toBeInTheDocument();

    stepHistoryBack();
    await waitFor(() => expect(window.location.pathname).toBe('/practice/speaking'));
    expect(await screen.findByRole('heading', { name: /speaking studio/i })).toBeInTheDocument();
  });

  it('supports browser Back through Placement stages while preserving answers, then back to Dashboard', async () => {
    mockDb.ensureDemoUser('Amine');
    const user = userEvent.setup();

    render(<App />);

    await user.click(await screen.findByRole('button', { name: /start placement test/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/placement'));

    const answerOption = await screen.findByRole('button', {
      name: /short-term vanity metrics often mask real downstream friction/i,
    });
    await user.click(answerOption);
    expect(answerOption).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /continue to speaking/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/placement');
      expect(window.location.search).toBe('?step=speaking');
    });
    expect(await screen.findByRole('heading', { name: /2\. speaking output/i })).toBeVisible();

    // Back to Stage 0 preserves listening selection
    stepHistoryBack();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/placement');
      expect(window.location.search).toBe('');
    });
    expect(
      await screen.findByRole('button', {
        name: /short-term vanity metrics often mask real downstream friction/i,
      }),
    ).toHaveAttribute('aria-pressed', 'true');

    // Back again returns to Dashboard
    stepHistoryBack();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(await screen.findByText(/today's training floor/i)).toBeInTheDocument();
  });

  it('hydrates directly on deep route URLs after reload', async () => {
    mockDb.ensureDemoUser('Amine');
    window.history.replaceState(null, '', '/weaknesses');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /drill my weaknesses/i }),
    ).toBeInTheDocument();
  });
});
