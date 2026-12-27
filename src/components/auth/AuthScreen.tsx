import { ArrowRight, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../../state/AppContext';

const INTEREST_OPTIONS = [
  'technology',
  'design',
  'career',
  'psychology',
  'cinema',
  'football',
  'science',
  'entrepreneurship',
];

type AuthMode = 'signin' | 'signup' | 'magic_link';

export function AuthScreen() {
  const {
    signInDemo,
    signInWithEmail,
    signUpWithEmail,
    sendMagicLink,
    isOfflineMode,
    theme,
    toggleTheme,
  } = useApp();
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([
    'technology',
    'career',
    'psychology',
  ]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleInterest = (topic: string) => {
    setSelectedInterests((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic],
    );
  };

  const switchMode = (next: AuthMode) => {
    setAuthMode(next);
    setAuthError(null);
    setAuthMessage(null);
  };

  const handleDemoSubmit = (event: FormEvent) => {
    event.preventDefault();
    signInDemo(displayName || 'Learner', selectedInterests);
  };

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setAuthError(null);
    setAuthMessage(null);

    if (!email.trim() || !email.includes('@')) {
      setAuthError('Enter a valid email address.');
      return;
    }

    if (authMode !== 'magic_link' && password.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (authMode === 'signin') {
        const res = await signInWithEmail(email, password);
        if (res.error) setAuthError(res.error);
      } else if (authMode === 'signup') {
        const res = await signUpWithEmail(email, password, displayName || 'Learner');
        if (res.error) setAuthError(res.error);
        if (res.message) setAuthMessage(res.message);
      } else {
        const res = await sendMagicLink(email);
        if (res.error) setAuthError(res.error);
        if (res.message) setAuthMessage(res.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-[100dvh] flex flex-col justify-between px-4 py-6 md:px-10 md:py-10"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}
    >
      <header className="flex items-center justify-between max-w-4xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg font-mono-metric text-sm font-semibold"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            aria-hidden="true"
          >
            C
          </span>
          <span className="text-base font-semibold tracking-tight">Cadence</span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="btn-secondary"
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          {theme === 'light' ? (
            <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{theme === 'light' ? 'Dark' : 'Light'}</span>
        </button>
      </header>

      <main className="max-w-4xl w-full mx-auto my-8 grid gap-8 md:grid-cols-[1.1fr_1fr] items-start">
        <section className="space-y-5">
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight leading-tight">
            Practice English by producing it, not studying flashcards.
          </h1>
          <p
            className="text-base leading-relaxed max-w-[54ch]"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Train all four skills independently with real human YouTube clips, accent-neutral
            speaking feedback, timed anti-translation drills, and writing diffs tuned to French,
            Arabic, and Darja transfer patterns.
          </p>
          <ul className="space-y-2.5 text-sm" style={{ color: 'var(--ink-secondary)' }}>
            <li className="flex items-center gap-2.5">
              <ShieldCheck
                size={16}
                strokeWidth={1.75}
                style={{ color: 'var(--accent)' }}
                aria-hidden="true"
              />
              <span>Independent A1–C2 grading for Listening, Speaking, Thinking, and Writing.</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck
                size={16}
                strokeWidth={1.75}
                style={{ color: 'var(--accent)' }}
                aria-hidden="true"
              />
              <span>Offline-ready mock adapters run locally with zero API keys required.</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck
                size={16}
                strokeWidth={1.75}
                style={{ color: 'var(--accent)' }}
                aria-hidden="true"
              />
              <span>
                Accents are never penalized — scoring focuses on clarity and natural phrasing.
              </span>
            </li>
          </ul>
        </section>

        <section className="surface-card p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {isOfflineMode ? 'Start offline coaching session' : 'Access your Cadence account'}
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
              {isOfflineMode
                ? 'Supabase keys are not configured yet. Continue locally with persisted mock data.'
                : 'Sign in, create an account, or receive a one-time magic link.'}
            </p>
          </div>

          {!isOfflineMode ? (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-3 gap-1 p-1 rounded-lg"
                style={{ backgroundColor: 'var(--bg-inset)' }}
              >
                {(
                  [
                    { id: 'signin', label: 'Sign in' },
                    { id: 'signup', label: 'Sign up' },
                    { id: 'magic_link', label: 'Magic link' },
                  ] as const
                ).map((tab) => {
                  const active = authMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchMode(tab.id)}
                      className="min-h-[38px] rounded-md text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        border: active
                          ? '1px solid var(--border-hairline)'
                          : '1px solid transparent',
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3" noValidate>
                {authMode === 'signup' ? (
                  <div>
                    <label htmlFor="auth-display-name" className="block text-sm font-medium mb-1">
                      Display name
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      placeholder="e.g., Amine"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-lg text-sm"
                      style={{
                        backgroundColor: 'var(--bg-inset)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                  </div>
                ) : null}

                <div>
                  <label htmlFor="auth-email" className="block text-sm font-medium mb-1">
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg text-sm"
                    style={{
                      backgroundColor: 'var(--bg-inset)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                </div>

                {authMode !== 'magic_link' ? (
                  <div>
                    <label htmlFor="auth-password" className="block text-sm font-medium mb-1">
                      Password
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-lg text-sm"
                      style={{
                        backgroundColor: 'var(--bg-inset)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                  </div>
                ) : null}

                {authError ? (
                  <p
                    role="alert"
                    className="text-sm px-3 py-2 rounded-lg"
                    style={{
                      backgroundColor: 'var(--status-danger-bg)',
                      color: 'var(--status-danger)',
                    }}
                  >
                    {authError}
                  </p>
                ) : null}

                {authMessage ? (
                  <p
                    role="status"
                    className="text-sm px-3 py-2 rounded-lg"
                    style={{
                      backgroundColor: 'var(--status-positive-bg)',
                      color: 'var(--status-positive)',
                    }}
                  >
                    {authMessage}
                  </p>
                ) : null}

                <button type="submit" disabled={submitting} className="btn-primary w-full">
                  {submitting
                    ? 'Processing...'
                    : authMode === 'signin'
                      ? 'Sign in with email'
                      : authMode === 'signup'
                        ? 'Create account'
                        : 'Send magic link'}
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleDemoSubmit} className="space-y-4">
              <div>
                <label htmlFor="display-name" className="block text-sm font-medium mb-1">
                  Your name
                </label>
                <input
                  id="display-name"
                  type="text"
                  placeholder="e.g., Amine"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg text-sm"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                />
              </div>

              <div>
                <span className="block text-sm font-medium mb-2">
                  Topics for your daily prompts
                </span>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((topic) => {
                    const selected = selectedInterests.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleInterest(topic)}
                        className="min-h-[36px] px-3 rounded-full text-xs font-medium capitalize cursor-pointer transition-colors"
                        style={{
                          backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-inset)',
                          color: selected ? 'var(--accent)' : 'var(--ink-secondary)',
                          border: `1px solid ${selected ? 'var(--accent)' : 'var(--border-hairline)'}`,
                        }}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button type="submit" className="btn-primary w-full">
                <span>Enter studio</span>
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          )}
        </section>
      </main>

      <footer
        className="max-w-4xl w-full mx-auto text-xs"
        style={{ color: 'var(--ink-secondary)' }}
      >
        No external keys are stored in the browser. Live AI calls route through Supabase Edge
        Functions.
      </footer>
    </div>
  );
}
