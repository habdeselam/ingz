import { ArrowRight, ChevronDown, EyeOff, Moon, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../../state/AppContext';
import { Badge } from '../ui/badge';
import { BrandMark } from '../ui/brand-mark';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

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

const PREVIEW_SKILLS = [
  { label: 'Listening', cefr: 'B2', score: 76 },
  { label: 'Speaking', cefr: 'B1', score: 64 },
  { label: 'Thinking', cefr: 'B1', score: 61 },
  { label: 'Writing', cefr: 'B2', score: 78 },
] as const;

const PREVIEW_WAVE = [28, 52, 86, 40, 74, 96, 58, 34, 82, 66, 44, 72, 90, 48, 32, 68, 54, 36];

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
    <div className="min-h-[100dvh] flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--ink-primary)] pt-safe pb-safe">
      {/* Top Bar */}
      <header className="w-full border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 md:px-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <div className="flex items-baseline gap-2">
              <span className="text-[15px] font-semibold tracking-[-0.02em]">Cadence</span>
              <span className="hidden sm:inline text-xs text-[var(--ink-tertiary)]">
                Output coach
              </span>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            className="min-h-[38px] px-3"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon size={15} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sun size={15} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </Button>
        </div>
      </header>

      {/* Split Hero + Auth Card (Headline -> Auth Card -> Studio Preview on Mobile) */}
      <main className="flex-1 flex items-center py-4 sm:py-9 px-4 sm:px-6 md:px-10">
        <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-5 lg:gap-x-14 lg:gap-y-7 items-start">
          {/* Headline + Lead (1st on Mobile, Col 1 Row 1 on Desktop) */}
          <div className="space-y-3.5 lg:col-start-1 lg:row-start-1 lg:self-end">
            <Badge
              variant="outline"
              className="font-mono-metric text-[11px] uppercase tracking-[0.06em] px-2.5 py-1 bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span>A1–C2 independent CEFR grading</span>
            </Badge>
            <h1 className="text-[1.75rem] sm:text-[2.25rem] lg:text-[2.6rem] font-semibold tracking-[-0.03em] leading-[1.12] max-w-[18ch] text-[var(--ink-primary)]">
              Practice English by producing it, not studying flashcards.
            </h1>
            <p className="text-sm sm:text-[15px] lg:text-base leading-relaxed text-[var(--ink-secondary)] max-w-[50ch]">
              Build natural fluency through real 60-second video clips, accent-neutral voice
              feedback, timed anti-translation drills, and writing diffs tuned to French, Arabic,
              and Darja patterns.
            </p>
          </div>

          {/* Crisp Auth Card (2nd on Mobile, Col 2 Centered Across Rows on Desktop) */}
          <section className="w-full max-w-[430px] mx-auto lg:ml-auto lg:mr-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center">
            <Card className="bg-[var(--bg-surface)] border-[var(--border-hairline)]">
              <CardHeader className="p-5 sm:p-6 pb-4">
                <CardTitle className="text-[1.2rem]">
                  {isOfflineMode ? 'Start offline coaching session' : 'Access your Cadence account'}
                </CardTitle>
                <CardDescription>
                  {isOfflineMode
                    ? 'Continue locally with persisted demo progress and mock voice adapters.'
                    : 'Sign in, create an account, or request a one-time email link.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-5 sm:p-6 pt-0 space-y-4">
                {!isOfflineMode ? (
                  <Tabs
                    value={authMode}
                    onValueChange={(value) => switchMode(value as AuthMode)}
                    className="w-full"
                  >
                    <TabsList aria-label="Authentication mode" className="grid grid-cols-3 w-full">
                      <TabsTrigger value="signin">Sign in</TabsTrigger>
                      <TabsTrigger value="signup">Sign up</TabsTrigger>
                      <TabsTrigger value="magic_link">Magic link</TabsTrigger>
                    </TabsList>

                    <form
                      onSubmit={(e) => void handleAuthSubmit(e)}
                      className="space-y-3.5 mt-4"
                      noValidate
                    >
                      {authMode === 'signup' ? (
                        <div className="space-y-1.5">
                          <Label htmlFor="auth-display-name">Display name</Label>
                          <Input
                            id="auth-display-name"
                            type="text"
                            placeholder="e.g., Amine"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                          />
                        </div>
                      ) : null}

                      <div className="space-y-1.5">
                        <Label htmlFor="auth-email">Email</Label>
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
                          <Label htmlFor="auth-password">Password</Label>
                          <Input
                            id="auth-password"
                            type="password"
                            placeholder="Minimum 8 characters"
                            autoComplete={
                              authMode === 'signup' ? 'new-password' : 'current-password'
                            }
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                        </div>
                      ) : null}

                      {authError ? (
                        <p
                          role="alert"
                          className="text-xs leading-relaxed px-3.5 py-2.5 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]"
                        >
                          {authError}
                        </p>
                      ) : null}

                      {authMessage ? (
                        <p
                          role="status"
                          className="text-xs leading-relaxed px-3.5 py-2.5 rounded-[var(--radius-control)] border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-[var(--status-positive)]"
                        >
                          {authMessage}
                        </p>
                      ) : null}

                      <Button type="submit" disabled={submitting} className="w-full">
                        {submitting
                          ? 'Processing...'
                          : authMode === 'signin'
                            ? 'Sign in with email'
                            : authMode === 'signup'
                              ? 'Create account'
                              : 'Send magic link'}
                      </Button>
                    </form>
                  </Tabs>
                ) : (
                  <form onSubmit={handleDemoSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="display-name">Your name</Label>
                      <Input
                        id="display-name"
                        type="text"
                        placeholder="e.g., Amine"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <span className="block text-sm font-medium text-[var(--ink-primary)]">
                        Topics for your daily prompts
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {INTEREST_OPTIONS.map((topic) => {
                          const selected = selectedInterests.includes(topic);
                          return (
                            <button
                              key={topic}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => toggleInterest(topic)}
                              className="min-h-[34px] px-3 rounded-full text-xs font-medium capitalize cursor-pointer border transition-colors"
                              style={{
                                backgroundColor: selected
                                  ? 'var(--accent-soft)'
                                  : 'var(--bg-inset)',
                                color: selected ? 'var(--accent)' : 'var(--ink-secondary)',
                                borderColor: selected
                                  ? 'var(--accent-border)'
                                  : 'var(--border-hairline)',
                              }}
                            >
                              {topic}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Button type="submit" className="w-full">
                      <span>Enter studio</span>
                      <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </form>
                )}

                <p className="text-[11px] leading-relaxed text-[var(--ink-tertiary)] text-center pt-1">
                  Independent A1–C2 scoring across Listening, Speaking, Thinking, and Writing.
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Product-Modeled Studio Preview (3rd on Mobile, Col 1 Row 2 on Desktop) */}
          <div className="lg:col-start-1 lg:row-start-2 space-y-2.5">
            <div className="lg:hidden flex items-center justify-center gap-1.5 text-xs font-medium text-[var(--ink-tertiary)] pt-0.5">
              <span>See how Cadence works</span>
              <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="rounded-[var(--radius-frame)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--surface-shadow)] space-y-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--ink-secondary)]">
                  Live studio diagnostic preview
                </span>
                <span className="font-mono-metric text-[11px] font-medium text-[var(--on-accent-soft)]">
                  4 independent skills
                </span>
              </div>

              {/* 4-Skill CEFR Strip (Thinking highlighted as Focus Next) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)] rounded-[10px] border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-elevated)]">
                {PREVIEW_SKILLS.map((skill) => {
                  const isFocus = skill.label === 'Thinking';
                  return (
                    <div
                      key={skill.label}
                      className={
                        isFocus
                          ? 'px-3 py-2.5 bg-[var(--accent-soft)] space-y-1.5'
                          : 'px-3 py-2.5 space-y-1.5'
                      }
                    >
                      <p
                        className={
                          isFocus
                            ? 'text-xs font-semibold text-[var(--on-accent-soft)] leading-tight'
                            : 'text-xs font-medium text-[var(--ink-secondary)] leading-tight'
                        }
                      >
                        {skill.label}
                      </p>
                      <div className="flex items-baseline justify-between gap-1">
                        <span
                          className={
                            isFocus
                              ? 'font-mono-metric text-xs font-semibold text-[var(--on-accent-soft)]'
                              : 'font-mono-metric text-xs font-semibold text-[var(--ink-primary)]'
                          }
                        >
                          {skill.cefr}
                        </span>
                        <span className="font-mono-metric text-[11px] text-[var(--ink-tertiary)]">
                          {skill.score}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom 2-column studio snippet: 60s Clip + Inline Transfer Diff */}
              <div className="grid gap-3 sm:grid-cols-[1.15fr_0.85fr]">
                <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                      60s clip · Founder debrief
                    </p>
                    <Badge variant="outline" className="font-mono-metric text-[10px] px-2 py-0.5">
                      <EyeOff size={11} strokeWidth={1.75} aria-hidden="true" />
                      <span>Subtitles off</span>
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono-metric text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-hairline)]">
                      154 WPM
                    </span>
                    <span className="font-mono-metric text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-hairline)]">
                      C1 idioms
                    </span>
                    <span className="font-mono-metric text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--on-accent-soft)] border border-[var(--accent-border)]">
                      1.2s latency
                    </span>
                  </div>
                  <div className="flex items-end gap-[3px] h-7 pt-0.5" aria-hidden="true">
                    {PREVIEW_WAVE.map((height, idx) => (
                      <span
                        key={idx}
                        className="flex-1 max-w-[6px] rounded-full"
                        style={{
                          height: `${height}%`,
                          backgroundColor: idx < 11 ? 'var(--accent)' : 'var(--border-strong)',
                          opacity: idx < 11 ? 0.9 : 0.65,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 flex flex-col justify-between gap-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--ink-tertiary)]">
                      Inline diff
                    </span>
                    <Badge variant="warning" className="text-[10px] px-2 py-0.5">
                      French transfer
                    </Badge>
                  </div>
                  <p className="font-mono-metric text-[11px] leading-relaxed text-[var(--ink-primary)]">
                    &ldquo;The rollout{' '}
                    <del className="px-1 py-0.5 rounded bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)] line-through">
                      depends of
                    </del>{' '}
                    <ins className="px-1 py-0.5 rounded bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] underline underline-offset-2">
                      depends on
                    </ins>{' '}
                    QA.&rdquo;
                  </p>
                  <p className="font-mono-metric text-[10px] text-[var(--ink-tertiary)]">
                    dépendre de → depend on
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Clean Non-Debug Footer */}
      <footer className="w-full border-t border-[var(--border-subtle)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-10 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs text-[var(--ink-tertiary)]">
          <span>Private voice &amp; writing studio</span>
          <span>Accent-neutral scoring focused on clarity and natural phrasing.</span>
        </div>
      </footer>
    </div>
  );
}
