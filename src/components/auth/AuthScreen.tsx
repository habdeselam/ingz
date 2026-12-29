import { useState, type FormEvent } from 'react';
import {
  DEFAULT_SPEAKING_INTEREST_IDS,
  resolveFavoriteCategoryIds,
  SPEAKING_CATEGORIES,
  toggleInterestWithCategoryId,
  type SpeakingCategoryId,
} from '../../data/speakingCategories';
import { useApp } from '../../state/AppContext';
import { LandingShowcase } from '../landing/LandingShowcase';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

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
    ...DEFAULT_SPEAKING_INTEREST_IDS,
  ]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedCategoryIds = resolveFavoriteCategoryIds(selectedInterests);

  const toggleCategory = (categoryId: SpeakingCategoryId) => {
    setSelectedInterests((prev) => toggleInterestWithCategoryId(prev, categoryId));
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

  const authCard = (
    <div className="max-w-[760px] mx-auto rounded-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--surface-shadow-lg)] p-6 sm:p-9 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-[42ch]">
          <h2 className="font-display text-[1.9rem] sm:text-[2.15rem] font-semibold tracking-[-0.03em] leading-tight">
            {isOfflineMode ? 'Start offline coaching session' : 'Enter the studio.'}
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            {isOfflineMode
              ? 'Continue locally with demo progress and mock voice adapters.'
              : 'Save your CEFR ladder and L1 transfer memory with email, signup, or a one-time link.'}
          </p>
        </div>
      </div>

      {!isOfflineMode ? (
        <Tabs
          value={authMode}
          onValueChange={(value) => switchMode(value as AuthMode)}
          className="w-full"
        >
          <TabsList
            aria-label="Authentication mode"
            className="grid grid-cols-3 w-full sm:w-fit min-w-[290px]"
          >
            <TabsTrigger value="signin">Sign in</TabsTrigger>
            <TabsTrigger value="signup">Sign up</TabsTrigger>
            <TabsTrigger value="magic_link">Magic link</TabsTrigger>
          </TabsList>

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4 mt-5" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              {authMode === 'signup' ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="auth-display-name" className="font-semibold text-xs">
                    Display name
                  </Label>
                  <Input
                    id="auth-display-name"
                    type="text"
                    placeholder="e.g., Amine"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
              ) : null}

              <div
                className={authMode === 'magic_link' ? 'space-y-1.5 sm:col-span-2' : 'space-y-1.5'}
              >
                <Label htmlFor="auth-email" className="font-semibold text-xs">
                  Email
                </Label>
                <Input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {authMode !== 'magic_link' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-password" className="font-semibold text-xs">
                    Password
                  </Label>
                  <Input
                    id="auth-password"
                    type="password"
                    placeholder="Minimum 8 characters"
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              ) : null}
            </div>

            {authError ? (
              <p
                role="alert"
                className="text-xs font-medium leading-relaxed px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
              >
                {authError}
              </p>
            ) : null}

            {authMessage ? (
              <p
                role="status"
                className="text-xs font-medium leading-relaxed px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)]"
              >
                {authMessage}
              </p>
            ) : null}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <Button
                type="submit"
                size="lg"
                disabled={submitting}
                className="w-full sm:w-auto sm:min-w-[200px]"
              >
                {submitting
                  ? 'Processing...'
                  : authMode === 'signin'
                    ? 'Sign in with email'
                    : authMode === 'signup'
                      ? 'Create account'
                      : 'Send magic link'}
              </Button>
              <span className="text-[11px] font-medium text-[var(--ink-tertiary)]">
                Accent-neutral scoring across all 4 skills.
              </span>
            </div>
          </form>
        </Tabs>
      ) : (
        <form onSubmit={handleDemoSubmit} className="space-y-5">
          <div className="space-y-1.5 max-w-sm">
            <Label htmlFor="display-name" className="font-semibold text-xs">
              Your name
            </Label>
            <Input
              id="display-name"
              type="text"
              placeholder="e.g., Amine"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--ink-primary)]">
              Topics for your daily prompts
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SPEAKING_CATEGORIES.map((category) => {
                const selected = selectedCategoryIds.includes(category.id);
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleCategory(category.id)}
                    className={
                      selected
                        ? 'min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer border bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border-[var(--obsidian-canvas)] dark:bg-[#f7f7f5] dark:text-[#090a0f] transition-colors'
                        : 'min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer border bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors'
                    }
                  >
                    {category.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <Button type="submit" size="lg" className="w-full sm:w-auto sm:min-w-[190px]">
              Enter studio
            </Button>
            <span className="text-[11px] font-medium text-[var(--ink-tertiary)]">
              No account needed in offline demo mode.
            </span>
          </div>
        </form>
      )}
    </div>
  );

  return <LandingShowcase theme={theme} onToggleTheme={toggleTheme} authSlot={authCard} />;
}
