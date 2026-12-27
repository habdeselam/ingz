import { ArrowRight, ChevronDown, EyeOff, Moon, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../../state/AppContext';
import { Badge } from '../ui/badge';
import { BrandMark } from '../ui/brand-mark';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { FluencyArcGauge } from '../ui/gauges';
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

const PREVIEW_RATIOS = [
  { label: 'Listening', cefr: 'B2', score: 76, color: 'var(--skill-listening)' },
  { label: 'Speaking', cefr: 'B1', score: 64, color: 'var(--skill-speaking)' },
  { label: 'Thinking', cefr: 'B1', score: 61, color: 'var(--skill-thinking)' },
  { label: 'Writing', cefr: 'B2', score: 78, color: 'var(--skill-writing)' },
] as const;

const PREVIEW_WAVE = [32, 60, 92, 48, 84, 100, 62, 38, 88, 70, 44, 78, 94, 52, 36];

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
      {/* Speak-Style Floating Glass Pill Top Bar */}
      <div className="sticky top-3 z-20 px-4 sm:px-6 lg:px-8 pt-2">
        <header className="max-w-[1160px] mx-auto h-16 px-4 sm:px-5 rounded-full bg-[var(--bg-surface-glass)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] flex items-center justify-between">
          <div className="flex items-center gap-2.5 pl-1">
            <BrandMark />
            <span className="text-[18px] font-extrabold tracking-[-0.03em]">Cadence</span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon size={15} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Sun size={15} strokeWidth={2} aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </Button>
        </header>
      </div>

      {/* Split Flagship Hero + Sculptural Auth Bento */}
      <main className="flex-1 flex items-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1160px] w-full mx-auto grid grid-cols-1 lg:grid-cols-[1.14fr_0.86fr] gap-8 lg:gap-x-14 lg:gap-y-8 items-start">
          {/* Headline + Lead */}
          <div className="space-y-4 lg:col-start-1 lg:row-start-1 lg:self-end">
            <Badge variant="accent" className="text-xs px-3 py-1.5">
              <span>Independent A1–C2 fluency coaching</span>
            </Badge>
            <h1 className="text-[2.25rem] sm:text-[3rem] lg:text-[3.35rem] font-extrabold tracking-[-0.038em] leading-[1.06] max-w-[16ch] text-[var(--ink-primary)]">
              Practice English by producing it, not studying flashcards.
            </h1>
            <p className="text-[15px] sm:text-base leading-relaxed text-[var(--ink-secondary)] max-w-[50ch]">
              Real 60-second video clips, accent-neutral speaking feedback, timed anti-translation
              drills, and writing diffs tuned to French, Arabic, and Darja patterns.
            </p>
          </div>

          {/* Sculptural Auth Bento Card */}
          <section className="w-full max-w-[440px] mx-auto lg:ml-auto lg:mr-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center">
            <Card className="rounded-[var(--radius-frame)] shadow-[var(--surface-shadow-lg)] border-[var(--border-hairline)]">
              <CardHeader className="p-6 sm:p-7 pb-4">
                <CardTitle className="text-[1.4rem] font-extrabold tracking-[-0.025em]">
                  {isOfflineMode ? 'Start offline coaching session' : 'Access your Cadence account'}
                </CardTitle>
                <CardDescription>
                  {isOfflineMode
                    ? 'Continue locally with demo progress and mock voice adapters.'
                    : 'Sign in, create an account, or request a one-time email link.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6 sm:p-7 pt-0 space-y-5">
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
                      className="space-y-4 mt-5"
                      noValidate
                    >
                      {authMode === 'signup' ? (
                        <div className="space-y-1.5">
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

                      <div className="space-y-1.5">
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

                      <Button type="submit" size="lg" disabled={submitting} className="w-full">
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
                        {INTEREST_OPTIONS.map((topic) => {
                          const selected = selectedInterests.includes(topic);
                          return (
                            <button
                              key={topic}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => toggleInterest(topic)}
                              className="min-h-[34px] px-3.5 rounded-full text-xs font-semibold capitalize cursor-pointer border transition-colors"
                              style={{
                                backgroundColor: selected ? 'var(--accent)' : 'var(--bg-elevated)',
                                color: selected ? '#ffffff' : 'var(--ink-secondary)',
                                borderColor: selected ? 'var(--accent)' : 'var(--border-hairline)',
                              }}
                            >
                              {topic}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Button type="submit" size="lg" className="w-full">
                      <span>Enter studio</span>
                      <ArrowRight size={16} strokeWidth={2.25} aria-hidden="true" />
                    </Button>
                  </form>
                )}

                <p className="text-[11px] font-medium leading-relaxed text-[var(--ink-tertiary)] text-center">
                  Scored independently across Listening, Speaking, Thinking, and Writing.
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Speak × Preply Visual Showcase Stage */}
          <div className="lg:col-start-1 lg:row-start-2 space-y-2.5">
            <div className="lg:hidden flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-tertiary)]">
              <span>See how Cadence works</span>
              <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
            </div>

            <div className="hero-stage p-5 sm:p-6 space-y-4">
              {/* Top Row: Preply Arc Gauge Card + Speak Floating Waveform Phrase Card */}
              <div className="grid gap-4 sm:grid-cols-[0.82fr_1.18fr]">
                <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-4 flex flex-col items-center justify-center">
                  <FluencyArcGauge value={74} label="Output fluency" size={160} />
                </div>

                <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent)] text-white text-[11px] font-bold">
                      <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                      <span>60s live clip</span>
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      <EyeOff size={11} strokeWidth={2} aria-hidden="true" />
                      <span>Subtitles off</span>
                    </Badge>
                  </div>

                  <div className="flex items-end gap-1 h-8" aria-hidden="true">
                    {PREVIEW_WAVE.map((height, idx) => (
                      <span
                        key={idx}
                        className="flex-1 rounded-full"
                        style={{
                          height: `${height}%`,
                          backgroundColor: idx < 10 ? 'var(--accent)' : 'var(--border-strong)',
                        }}
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--ink-primary)] truncate">
                      154 WPM · C1 idioms
                    </span>
                    <span className="font-mono-metric font-bold text-[var(--on-accent-soft)] bg-[var(--accent-soft)] px-2.5 py-0.5 rounded-full">
                      1.2s start
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Row: Preply-Style Output Bars + Inline Transfer Flag */}
              <div className="grid gap-4 sm:grid-cols-[1.1fr_0.9fr]">
                <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-4 space-y-2.5">
                  {PREVIEW_RATIOS.map((skill) => (
                    <div key={skill.label} className="flex items-center gap-2.5 text-xs">
                      <span className="w-[62px] font-semibold text-[var(--ink-secondary)] shrink-0">
                        {skill.label}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${skill.score}%`, backgroundColor: skill.color }}
                        />
                      </div>
                      <span className="font-mono-metric font-bold text-[var(--ink-primary)] w-7 text-right">
                        {skill.cefr}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-4 flex flex-col justify-between gap-2">
                  <Badge variant="danger" className="w-fit text-[10px]">
                    French transfer
                  </Badge>
                  <p className="text-xs font-medium leading-relaxed text-[var(--ink-primary)]">
                    &ldquo;Launch{' '}
                    <del className="px-1 py-0.5 rounded bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)] line-through">
                      depends of
                    </del>{' '}
                    <ins className="px-1 py-0.5 rounded bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] font-semibold no-underline">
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

      <footer className="w-full px-4 sm:px-6 lg:px-8 py-5">
        <div className="max-w-[1160px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs font-medium text-[var(--ink-tertiary)]">
          <span>Private voice &amp; writing studio</span>
          <span>Accent-neutral scoring focused on clarity and natural phrasing.</span>
        </div>
      </footer>
    </div>
  );
}
