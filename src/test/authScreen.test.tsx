import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthScreen } from '../components/auth/AuthScreen';
import { mockDb } from '../lib/mockDb';
import * as runtimeModule from '../services/runtimeFactory';
import { AppProvider } from '../state/AppContext';

describe('Round 1 — AuthScreen modes, validation, and error handling', () => {
  beforeEach(() => {
    mockDb.reset();
    runtimeModule.resetRuntimeServicesForTests();
    vi.restoreAllMocks();
  });

  it('shows offline demo session flow when running in mock mode', () => {
    render(
      <AppProvider>
        <AuthScreen />
      </AppProvider>,
    );
    expect(screen.getByText(/start offline coaching session/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /enter studio/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /magic link/i })).not.toBeInTheDocument();
  });

  it('switches between Sign in, Sign up, and Magic link in live mode and renders validation errors', async () => {
    const fakeSupabase = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { message: 'Invalid login credentials' },
        }),
        signUp: vi.fn().mockResolvedValue({
          data: { user: { id: 'u1' }, session: null },
          error: null,
        }),
        signInWithOtp: vi.fn().mockResolvedValue({ data: {}, error: null }),
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
      from: vi.fn(),
      rpc: vi.fn(),
    };

    const liveRuntime = runtimeModule.createRuntimeServices({
      useMocks: false,
      supabaseClient: fakeSupabase as never,
    });
    vi.spyOn(runtimeModule, 'getRuntimeServices').mockReturnValue(liveRuntime);

    const user = userEvent.setup();
    render(
      <AppProvider>
        <AuthScreen />
      </AppProvider>,
    );

    // Wait for initial hydration to complete
    const signInTab = await screen.findByRole('tab', { name: /sign in/i });
    const signUpTab = screen.getByRole('tab', { name: /sign up/i });
    const magicTab = screen.getByRole('tab', { name: /magic link/i });

    expect(signInTab).toHaveAttribute('aria-selected', 'true');

    // Trigger client-side email validation
    await user.click(screen.getByRole('button', { name: /sign in with email/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email/i);

    // Trigger sanitized wrong-credentials error
    await user.type(screen.getByLabelText(/email/i), 'learner@example.com');
    await user.type(screen.getByLabelText(/password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /sign in with email/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/incorrect email or password/i);

    // Switch to Sign up
    await user.click(signUpTab);
    expect(signUpTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/display name/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/check your email/i);

    // Switch to Magic link
    await user.click(magicTab);
    expect(magicTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /send magic link/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/magic link sent/i);
  });
});
