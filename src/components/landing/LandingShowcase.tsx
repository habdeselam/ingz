import { EyeOff, Moon, Pause, Play, ShieldCheck, Sun } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { BrandMark } from '../ui/brand-mark';
import { Button } from '../ui/button';

type StudioDemoId = 'listening' | 'speaking' | 'thinking' | 'writing';
type L1LabId = 'fr' | 'ar' | 'dz';

interface LandingShowcaseProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  authSlot: ReactNode;
}

const STUDIO_DEMOS: ReadonlyArray<{
  id: StudioDemoId;
  label: string;
  title: string;
  kicker: string;
  summary: string;
}> = [
  {
    id: 'listening',
    label: 'Listening',
    title: 'Real 45–90s YouTube clips, subtitles locked off.',
    kicker: 'Listening cinema',
    summary:
      'Decode tone, implication, and natural pacing before revealing a single word of transcript.',
  },
  {
    id: 'speaking',
    label: 'Speaking',
    title: 'Accent-neutral feedback with filler telemetry.',
    kicker: 'Broadcast deck',
    summary:
      'Every um, uh, and long pause is pinned directly inside your transcript alongside a shadowable rewrite.',
  },
  {
    id: 'thinking',
    label: 'Thinking',
    title: 'Break the mental translation loop under 20s.',
    kicker: 'Anti-translation sprint',
    summary:
      'Measured onset latency trains instinctive English retrieval before French or Arabic syntax takes over.',
  },
  {
    id: 'writing',
    label: 'Writing',
    title: 'Editorial diffs tuned to three native tones.',
    kicker: 'Writing diff desk',
    summary:
      'Compare Conversational, Concise, and Professional rewrites with inline deletions, additions, and L1 notes.',
  },
];

const CEFR_LADDER = [
  { skill: 'Listening', tier: 'C1', score: 82, color: '#F7F7F5' },
  { skill: 'Speaking', tier: 'B2', score: 68, color: '#FF4D2D' },
  { skill: 'Thinking', tier: 'B2', score: 61, color: '#FF4D2D' },
  { skill: 'Writing', tier: 'B2+', score: 74, color: '#F7F7F5' },
] as const;

const TRANSFER_LAB: Record<
  L1LabId,
  ReadonlyArray<{ category: string; wrong: string; right: string; note: string }>
> = {
  fr: [
    {
      category: 'Preposition transfer',
      wrong: 'depends of',
      right: 'depends on',
      note: 'French dépendre de maps to of. English pairs depend with on.',
    },
    {
      category: 'Verb collocation',
      wrong: 'make a feedback',
      right: 'give feedback',
      note: 'Avoid defaulting to make wherever faire appears in French. Feedback is uncountable.',
    },
    {
      category: 'False friend',
      wrong: 'actually (now)',
      right: 'currently',
      note: 'Actuellement means currently. In English, actually signals contradiction or fact.',
    },
  ],
  ar: [
    {
      category: 'Article transfer',
      wrong: 'the life is busy',
      right: 'life is busy',
      note: 'Arabic definite prefix al- attaches to abstract nouns that stay bare in English.',
    },
    {
      category: 'Copula verb',
      wrong: 'I am agree',
      right: 'I agree',
      note: 'Agree is already a full verb in English — omit am/is/are before it.',
    },
    {
      category: 'Preposition frame',
      wrong: 'in the same time',
      right: 'at the same time',
      note: 'English anchors simultaneous time points with at, not in.',
    },
  ],
  dz: [
    {
      category: 'FR / DZ false friend',
      wrong: 'assist to the call',
      right: 'attend the call',
      note: 'Assister à means attend. Assist in English means to help someone.',
    },
    {
      category: 'Light-verb calque',
      wrong: 'do a delay',
      right: 'push it back',
      note: 'Prefer crisp English phrasal verbs over literal do/make + noun constructions.',
    },
    {
      category: 'Everyday verb',
      wrong: 'close the light',
      right: 'turn off the light',
      note: 'English reserves close for doors and windows; devices and lights turn off.',
    },
  ],
};

const SPEAKING_WAVE = [26, 62, 88, 38, 96, 52, 78, 32, 84, 60, 44, 90, 56, 30];

export function LandingShowcase({ theme, onToggleTheme, authSlot }: LandingShowcaseProps) {
  const [activeStudio, setActiveStudio] = useState<StudioDemoId>('listening');
  const [activeL1, setActiveL1] = useState<L1LabId>('fr');
  const [demoAnswer, setDemoAnswer] = useState<number>(1);
  const [demoPlaying, setDemoPlaying] = useState(false);

  const selectStudioFromHero = (id: StudioDemoId) => {
    setActiveStudio(id);
    const el = document.getElementById('studios');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const currentStudio = STUDIO_DEMOS.find((item) => item.id === activeStudio) ?? STUDIO_DEMOS[0];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Minimal Floating Glass Pill Navigation */}
      <div className="sticky top-3 z-30 px-3 sm:px-6 lg:px-8 pt-safe">
        <header className="max-w-[1200px] mx-auto h-14 sm:h-16 px-3.5 sm:px-5 rounded-full bg-[var(--bg-surface-glass)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] flex items-center justify-between gap-3">
          <a
            href="#top"
            className="flex items-center gap-2 sm:gap-2.5 pl-1 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-[var(--vermilion)]"
          >
            <BrandMark />
            <span className="font-display text-[19px] sm:text-[21px] font-semibold tracking-[-0.03em] leading-none">
              Cadence
            </span>
          </a>

          <nav
            aria-label="Landing sections"
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[var(--ink-secondary)]"
          >
            <a href="#method" className="hover:text-[var(--ink-primary)] transition-colors">
              Method
            </a>
            <a href="#studios" className="hover:text-[var(--ink-primary)] transition-colors">
              4 Studios
            </a>
            <a href="#cefr" className="hover:text-[var(--ink-primary)] transition-colors">
              CEFR Ladder
            </a>
            <a href="#transfers" className="hover:text-[var(--ink-primary)] transition-colors">
              Transfers
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleTheme}
              className="h-9 w-9 min-h-[36px] min-w-[36px] sm:h-10 sm:w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? (
                <Moon size={15} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Sun size={15} strokeWidth={2} aria-hidden="true" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => scrollTo('auth-studio')}
            >
              Sign in
            </Button>

            <Button size="sm" onClick={() => scrollTo('auth-studio')}>
              Start free
            </Button>
          </div>
        </header>
      </div>

      <main id="top" className="flex-1 w-full overflow-x-clip">
        {/* Hero — Gallery Chalk + Monumental Fraunces + Brilliant-Style Fanned Studio Deck */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 lg:pt-16 pb-10 sm:pb-14">
          <div className="flex flex-col items-center text-center max-w-[820px] mx-auto space-y-5 sm:space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)] font-mono-metric text-[11px] sm:text-xs font-medium text-[var(--ink-secondary)]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[var(--vermilion)] shrink-0"
                aria-hidden="true"
              />
              <span>FR / AR / DZ output school · CEFR A1–C2</span>
            </div>

            <h1 className="font-display text-[2.45rem] sm:text-[3.6rem] lg:text-[4.35rem] font-semibold tracking-[-0.038em] leading-[1.03] text-[var(--ink-primary)] text-balance">
              Practice English by producing it, not studying flashcards.
            </h1>

            <p className="text-[15px] sm:text-[17px] leading-[1.6] text-[var(--ink-secondary)] max-w-[56ch]">
              Speaking isn&apos;t the final step — it&apos;s where you start. Train independent
              Listening, Speaking, Thinking, and Writing with real-clip immersion and native
              transfer feedback.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto pt-1">
              <Button size="lg" onClick={() => scrollTo('auth-studio')}>
                Start free
              </Button>
              <Button variant="secondary" size="lg" onClick={() => scrollTo('studios')}>
                Explore 4 studios
              </Button>
            </div>
          </div>

          {/* Desktop Fanned Arc of 5 Tactile Vector Studio Cards (Brilliant-Inspired) */}
          <div
            className="hidden lg:flex items-end justify-center gap-3 xl:gap-4 mt-12 pt-4 pb-6 px-2"
            aria-label="Preview the four Cadence output studios"
          >
            {/* Card 1 — Listening Cinema */}
            <button
              type="button"
              onClick={() => selectStudioFromHero('listening')}
              className="fanned-card w-[204px] xl:w-[218px] shrink-0 text-left rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow-lg)] p-4 flex flex-col gap-3 cursor-pointer"
              style={{ transform: 'rotate(-4.5deg) translateY(16px)', zIndex: 2 }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-metric">
                <span className="text-[var(--ink-tertiary)]">01</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--vermilion-soft)] text-[var(--on-vermilion-soft)] font-semibold">
                  60s Clip
                </span>
              </div>
              <div className="h-[88px] rounded-[14px] bg-[var(--obsidian-canvas)] p-3 flex items-center justify-center overflow-hidden">
                <svg viewBox="0 0 180 60" className="w-full h-14" aria-hidden="true">
                  <path
                    d="M4 32 C 28 10, 52 54, 78 30 S 132 10, 176 32"
                    fill="none"
                    stroke="rgba(247,247,245,0.22)"
                    strokeWidth="2"
                  />
                  <path
                    d="M4 30 C 28 50, 54 12, 82 30 S 136 48, 176 28"
                    fill="none"
                    stroke="#FF4D2D"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx="90" cy="30" r="10" fill="#FF5232" />
                  <polygon points="88,26 88,34 95,30" fill="#171C26" />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-bold tracking-[-0.015em] text-[var(--ink-primary)]">
                  Listening Cinema
                </p>
                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  Subtitles locked off until you decode implicit intent.
                </p>
              </div>
            </button>

            {/* Card 2 — Speaking Console */}
            <button
              type="button"
              onClick={() => selectStudioFromHero('speaking')}
              className="fanned-card w-[204px] xl:w-[218px] shrink-0 text-left rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow-lg)] p-4 flex flex-col gap-3 cursor-pointer"
              style={{ transform: 'rotate(-2deg) translateY(4px)', zIndex: 4 }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-metric">
                <span className="text-[var(--ink-tertiary)]">02</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--bg-inset)] text-[var(--ink-primary)] font-semibold">
                  Live REC
                </span>
              </div>
              <div className="h-[88px] rounded-[14px] bg-[var(--bg-inset)] px-4 flex items-center justify-center gap-2">
                {[32, 56, 86, 48, 94, 62, 76, 40, 26].map((h, i) => (
                  <span
                    key={i}
                    className="w-1.5 rounded-full"
                    style={{
                      height: `${Math.round(h * 0.6)}px`,
                      backgroundColor:
                        i === 2 || i === 4
                          ? 'var(--vermilion)'
                          : i > 6
                            ? 'var(--border-strong)'
                            : 'var(--ink-primary)',
                    }}
                  />
                ))}
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-bold tracking-[-0.015em] text-[var(--ink-primary)]">
                  Speaking Console
                </p>
                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  Filler telemetry and natural native rewrites.
                </p>
              </div>
            </button>

            {/* Card 3 — CENTER SOFT MIST-SLATE FEATURED CARD: Thinking Sprint */}
            <button
              type="button"
              onClick={() => selectStudioFromHero('thinking')}
              className="fanned-card w-[224px] xl:w-[238px] shrink-0 text-left rounded-[24px] bg-[var(--bg-featured)] text-[var(--ink-primary)] border-[1.5px] border-[var(--vermilion-border)] shadow-[0_24px_48px_-20px_rgba(42,51,70,0.22)] p-4 flex flex-col gap-3.5 cursor-pointer"
              style={{ transform: 'translateY(-12px)', zIndex: 8 }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-metric">
                <span className="text-[var(--ink-tertiary)]">03</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--vermilion-soft)] text-[var(--on-vermilion-soft)] border border-[var(--vermilion-border)] font-semibold">
                  20s Sprint
                </span>
              </div>
              <div className="h-[100px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-featured)] flex items-center justify-center">
                <svg viewBox="0 0 80 80" className="h-[72px] w-[72px]" aria-hidden="true">
                  <circle
                    cx="40"
                    cy="40"
                    r="30"
                    fill="none"
                    stroke="var(--border-strong)"
                    strokeWidth="5.5"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r="30"
                    fill="none"
                    stroke="var(--vermilion)"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray="188.5"
                    strokeDashoffset="44"
                    transform="rotate(-90 40 40)"
                  />
                  <text
                    x="40"
                    y="45"
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="14"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    1.4s
                  </text>
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ink-primary)]">
                  Thinking Sprint
                </p>
                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  Anti-translation reflex under a calm 20-second clock.
                </p>
              </div>
            </button>

            {/* Card 4 — Writing Diff Desk */}
            <button
              type="button"
              onClick={() => selectStudioFromHero('writing')}
              className="fanned-card w-[204px] xl:w-[218px] shrink-0 text-left rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow-lg)] p-4 flex flex-col gap-3 cursor-pointer"
              style={{ transform: 'rotate(2deg) translateY(4px)', zIndex: 4 }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-metric">
                <span className="text-[var(--ink-tertiary)]">04</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--bg-inset)] text-[var(--ink-primary)] font-semibold">
                  L1 Diff
                </span>
              </div>
              <div className="h-[88px] rounded-[14px] bg-[var(--bg-inset)] px-4 flex flex-col justify-center gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-14 rounded-full bg-[#DC2626]/75" />
                  <span className="h-1.5 w-16 rounded-full bg-[#15803D]/70" />
                </div>
                <span className="h-1.5 w-full rounded-full bg-[var(--ink-primary)]" />
                <span className="h-1.5 w-3/4 rounded-full bg-[var(--border-strong)]" />
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-bold tracking-[-0.015em] text-[var(--ink-primary)]">
                  Writing Diff Desk
                </p>
                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  Inline word diffs tuned for FR, AR, and DZ habits.
                </p>
              </div>
            </button>

            {/* Card 5 — 4-Skill Ladder */}
            <button
              type="button"
              onClick={() => scrollTo('cefr')}
              className="fanned-card w-[204px] xl:w-[218px] shrink-0 text-left rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow-lg)] p-4 flex flex-col gap-3 cursor-pointer"
              style={{ transform: 'rotate(4.5deg) translateY(16px)', zIndex: 2 }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono-metric">
                <span className="text-[var(--ink-tertiary)]">05</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--bg-inset)] text-[var(--ink-primary)] font-semibold">
                  CEFR A1–C2
                </span>
              </div>
              <div className="h-[88px] rounded-[14px] bg-[var(--bg-inset)] px-4 flex items-end justify-center gap-2.5 pb-4">
                {[30, 50, 68, 56, 38].map((h, i) => (
                  <span
                    key={i}
                    className="w-3 rounded-full"
                    style={{
                      height: `${h}px`,
                      backgroundColor:
                        i === 2
                          ? 'var(--vermilion)'
                          : i === 1
                            ? 'var(--ink-primary)'
                            : 'var(--border-strong)',
                    }}
                  />
                ))}
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-bold tracking-[-0.015em] text-[var(--ink-primary)]">
                  4-Skill Ladder
                </p>
                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  Track Listening, Speaking, Thinking, and Writing separately.
                </p>
              </div>
            </button>
          </div>

          {/* Mobile & Tablet Compact 2-Card Studio Teaser */}
          <div className="grid grid-cols-2 gap-3 mt-8 lg:hidden">
            <button
              type="button"
              onClick={() => selectStudioFromHero('thinking')}
              className="text-left rounded-[18px] bg-[var(--bg-featured)] text-[var(--ink-primary)] border-[1.5px] border-[var(--vermilion-border)] p-4 space-y-2 cursor-pointer"
            >
              <span className="font-mono-metric text-[11px] font-semibold text-[var(--on-vermilion-soft)]">
                20s Sprint
              </span>
              <p className="font-display text-[17px] font-semibold leading-tight">
                Thinking Reflex
              </p>
              <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                Stop translating in your head.
              </p>
            </button>
            <button
              type="button"
              onClick={() => selectStudioFromHero('listening')}
              className="text-left rounded-[18px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-4 space-y-2 cursor-pointer"
            >
              <span className="font-mono-metric text-[11px] font-semibold text-[var(--ink-tertiary)]">
                60s Clip
              </span>
              <p className="font-display text-[17px] font-semibold leading-tight text-[var(--ink-primary)]">
                Listening Cinema
              </p>
              <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                Subtitles locked off.
              </p>
            </button>
          </div>
        </section>

        {/* Lingoda-Style Docked 4-Metric Credibility Strip */}
        <section className="border-y border-[var(--border-hairline)] bg-[var(--bg-elevated)]/65">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-8 grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
            <div className="space-y-1">
              <p className="font-mono-metric text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
                45–90s
              </p>
              <p className="text-xs font-medium text-[var(--ink-secondary)]">Real YouTube clips</p>
            </div>
            <div className="space-y-1">
              <p className="font-mono-metric text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
                4 Tiers
              </p>
              <p className="text-xs font-medium text-[var(--ink-secondary)]">
                Independent CEFR rails
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-mono-metric text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[var(--vermilion)]">
                0%
              </p>
              <p className="text-xs font-medium text-[var(--ink-secondary)]">Accent penalty</p>
            </div>
            <div className="space-y-1">
              <p className="font-mono-metric text-[20px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                FR · AR · DZ
              </p>
              <p className="text-xs font-medium text-[var(--ink-secondary)]">Transfer memory</p>
            </div>
          </div>
        </section>

        {/* Interactive 4-Studio Demo Section */}
        <section
          id="studios"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-8 sm:space-y-10"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-[540px]">
              <h2 className="font-display text-[2rem] sm:text-[2.85rem] font-semibold tracking-[-0.035em] leading-[1.06]">
                Four studios built for real output.
              </h2>
              <p className="text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                {currentStudio.summary}
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Preview studio demos"
              className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex gap-1 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
            >
              {STUDIO_DEMOS.map((studio) => {
                const active = activeStudio === studio.id;
                return (
                  <button
                    key={studio.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveStudio(studio.id)}
                    className={cn(
                      'min-h-[38px] px-2 sm:px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap',
                      active
                        ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                    )}
                  >
                    {studio.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Split Studio Preview */}
          <div className="rounded-[24px] overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--surface-shadow-lg)] grid lg:grid-cols-[1.18fr_0.82fr]">
            {/* Left — Pitch Obsidian Interactive Stage */}
            <div className="bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] p-6 sm:p-8 flex flex-col justify-between min-h-[290px] sm:min-h-[330px] gap-6">
              {activeStudio === 'listening' ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-metric">
                    <span className="inline-flex items-center gap-1.5 text-[var(--obsidian-muted)]">
                      <EyeOff size={13} className="text-[#FF4D2D]" aria-hidden="true" />
                      <span>Subtitles locked off · cc_load_policy=0</span>
                    </span>
                    <span className="text-[#FF7A61]">00:54 · B2–C1</span>
                  </div>
                  <div className="flex flex-col items-center gap-5">
                    <svg
                      viewBox="0 0 360 64"
                      className="w-full max-w-[380px] h-14"
                      aria-hidden="true"
                    >
                      <path
                        d="M0 32 Q 30 8, 60 32 T 120 32 T 180 32 T 240 32 T 300 32 T 360 32"
                        fill="none"
                        stroke="rgba(247,247,245,0.16)"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M0 32 Q 36 56, 72 32 T 144 32 T 216 32 T 288 32"
                        fill="none"
                        stroke="#FF4D2D"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                    </svg>
                    <button
                      type="button"
                      onClick={() => setDemoPlaying((p) => !p)}
                      className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full bg-[#FF5232] hover:bg-[#FF6B4E] text-[#171C26] text-xs font-bold cursor-pointer transition-colors"
                    >
                      {demoPlaying ? (
                        <Pause size={14} fill="currentColor" aria-hidden="true" />
                      ) : (
                        <Play size={14} fill="currentColor" aria-hidden="true" />
                      )}
                      <span>{demoPlaying ? 'Playing preview clip' : 'Play 54s Briefing Clip'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--obsidian-muted)]">
                    Speaker: Product VP, London — pushing back on an unrealistic Q3 deadline.
                  </p>
                </>
              ) : null}

              {activeStudio === 'speaking' ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-metric">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#FF4D2D] rec-lamp-live" />
                      <span>REC · 00:14 / 00:45</span>
                    </span>
                    <span className="text-[var(--obsidian-muted)]">138 WPM</span>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 h-20 rounded-[16px] bg-[var(--obsidian-card)] border border-[var(--obsidian-border)] px-6">
                    {SPEAKING_WAVE.map((h, i) => (
                      <span
                        key={i}
                        className="w-1.5 rounded-full"
                        style={{
                          height: `${Math.round(h * 0.65)}px`,
                          backgroundColor: i % 3 === 1 ? '#FF4D2D' : i > 10 ? '#343848' : '#F7F7F5',
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-metric text-[var(--obsidian-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={13} className="text-[#FF4D2D]" aria-hidden="true" />
                      <span>Accent-neutral rubric</span>
                    </span>
                    <span>Clarity 92% · 0% penalty</span>
                  </div>
                </>
              ) : null}

              {activeStudio === 'thinking' ? (
                <>
                  <div className="flex items-center justify-between text-[11px] font-mono-metric">
                    <span className="text-[#FF7A61]">Anti-translation clock</span>
                    <span className="text-[var(--obsidian-muted)]">Target &lt; 1.8s onset</span>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
                    <svg viewBox="0 0 96 96" className="h-24 w-24 shrink-0" aria-hidden="true">
                      <circle cx="48" cy="48" r="38" fill="none" stroke="#45526E" strokeWidth="7" />
                      <circle
                        cx="48"
                        cy="48"
                        r="38"
                        fill="none"
                        stroke="#FF5232"
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeDasharray="238.7"
                        strokeDashoffset="62"
                        transform="rotate(-90 48 48)"
                      />
                      <text
                        x="48"
                        y="53"
                        textAnchor="middle"
                        fill="#F8F9FB"
                        fontSize="18"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        1.4s
                      </text>
                    </svg>
                    <p className="font-display text-[22px] sm:text-[24px] leading-snug text-center sm:text-left">
                      &ldquo;A client asks why the migration slipped 48 hours. Reply
                      immediately.&rdquo;
                    </p>
                  </div>
                  <p className="text-[11px] font-mono-metric text-[var(--obsidian-muted)]">
                    Measured from prompt reveal to first spoken syllable.
                  </p>
                </>
              ) : null}

              {activeStudio === 'writing' ? (
                <>
                  <div className="flex items-center justify-between text-[11px] font-mono-metric">
                    <span className="text-[var(--obsidian-muted)]">Raw learner draft</span>
                    <span className="text-[#FF7A61]">3 L1 transfers flagged</span>
                  </div>
                  <p className="font-display text-[20px] sm:text-[23px] leading-relaxed text-[var(--obsidian-ink)]">
                    &ldquo;I am agree with the roadmap. It depends of the API team, so please make
                    me a feedback before Thursday.&rdquo;
                  </p>
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono-metric">
                    <span className="px-2.5 py-1 rounded-full bg-[#2A1512] text-[#FF8F7A] border border-[#54241C]">
                      FR: dépendre de
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#2A1512] text-[#FF8F7A] border border-[#54241C]">
                      FR: faire un retour
                    </span>
                  </div>
                </>
              ) : null}
            </div>

            {/* Right — Interactive Gallery Chalk Output Panel */}
            <div className="p-6 sm:p-8 flex flex-col justify-between gap-5 bg-[var(--bg-surface)]">
              {activeStudio === 'listening' ? (
                <>
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-[var(--ink-tertiary)]">
                      Implicit meaning check
                    </p>
                    <h3 className="font-display text-[21px] font-semibold leading-snug tracking-[-0.02em]">
                      What does the speaker imply by &ldquo;let&apos;s revisit the scope before
                      Friday&rdquo;?
                    </h3>
                    <div className="space-y-2.5">
                      {[
                        'The current timeline is comfortable as written.',
                        'Features must be cut to protect the launch date.',
                      ].map((opt, idx) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDemoAnswer(idx)}
                          className={cn(
                            'w-full text-left px-4 py-3 rounded-[12px] text-[13px] font-medium border cursor-pointer transition-colors',
                            demoAnswer === idx
                              ? 'border-[var(--ink-primary)] bg-[var(--bg-inset)] text-[var(--ink-primary)] font-semibold'
                              : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]',
                          )}
                        >
                          {String.fromCharCode(65 + idx)}. {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-3 border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--ink-tertiary)]">Transcript locked</span>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      Submit answers &amp; reveal transcript
                    </span>
                  </div>
                </>
              ) : null}

              {activeStudio === 'speaking' ? (
                <>
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[var(--ink-tertiary)]">
                      Natural native rewrite
                    </p>
                    <p className="text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                      Raw:{' '}
                      <span className="px-1.5 py-0.5 rounded bg-[var(--status-warning-bg)] text-[var(--on-warning-soft)] font-medium">
                        euh
                      </span>{' '}
                      It{' '}
                      <del className="px-1 py-0.5 rounded bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]">
                        depends of
                      </del>{' '}
                      the index, so basically Monday works.
                    </p>
                    <p className="font-display text-[20px] leading-snug text-[var(--ink-primary)] pt-2">
                      &ldquo;It depends on the database index — we caught the lag yesterday, so
                      we&apos;ll ship cleanly Monday.&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-3 border-t border-[var(--border-subtle)] font-mono-metric">
                    <span className="text-[var(--ink-tertiary)]">2 fillers · 1 FR transfer</span>
                    <span className="text-[var(--on-positive-soft)] font-semibold">
                      Shadow audio 0.85x / 1.0x
                    </span>
                  </div>
                </>
              ) : null}

              {activeStudio === 'thinking' ? (
                <>
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[var(--ink-tertiary)]">
                      Latency coaching readout
                    </p>
                    <h3 className="font-display text-[22px] font-semibold leading-snug">
                      Instinctive response band
                    </h3>
                    <p className="text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                      Starting in 1.4 seconds means you retrieved the sentence frame directly in
                      English instead of building it in French or Arabic first.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--border-subtle)] font-mono-metric text-xs">
                    <div className="p-2.5 rounded-[10px] bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] text-center">
                      <div className="font-bold">&lt; 2s</div>
                      <div className="text-[10px] opacity-80">Instinct</div>
                    </div>
                    <div className="p-2.5 rounded-[10px] bg-[var(--status-warning-bg)] text-[var(--on-warning-soft)] text-center">
                      <div className="font-bold">2–4s</div>
                      <div className="text-[10px] opacity-80">Hesitating</div>
                    </div>
                    <div className="p-2.5 rounded-[10px] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)] text-center">
                      <div className="font-bold">&gt; 4s</div>
                      <div className="text-[10px] opacity-80">Translating</div>
                    </div>
                  </div>
                </>
              ) : null}

              {activeStudio === 'writing' ? (
                <>
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[var(--ink-tertiary)]">
                      Inline word diff · Professional
                    </p>
                    <p className="text-[15px] leading-8 text-[var(--ink-primary)]">
                      <del className="px-1.5 py-0.5 rounded bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]">
                        I am agree
                      </del>{' '}
                      <ins className="px-1.5 py-0.5 rounded bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] font-semibold no-underline">
                        I agree
                      </ins>{' '}
                      with the roadmap. It{' '}
                      <del className="px-1.5 py-0.5 rounded bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]">
                        depends of
                      </del>{' '}
                      <ins className="px-1.5 py-0.5 rounded bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] font-semibold no-underline">
                        depends on
                      </ins>{' '}
                      the API team, so please{' '}
                      <ins className="px-1.5 py-0.5 rounded bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] font-semibold no-underline">
                        share your feedback
                      </ins>{' '}
                      by Thursday.
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-3 border-t border-[var(--border-subtle)] font-mono-metric">
                    <span className="text-[var(--on-danger-soft)]">-5 removed</span>
                    <span className="text-[var(--on-positive-soft)]">+5 added</span>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </section>

        {/* Full-Bleed Pitch Obsidian Contrast Band — Method + Unified CEFR A1–C2 Ladder */}
        <section
          id="method"
          className="scroll-mt-20 w-full bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] py-16 sm:py-24"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="grid lg:grid-cols-[0.92fr_1.08fr] gap-8 lg:gap-12 items-start">
              <div className="space-y-4">
                <h2 className="font-display text-[2.1rem] sm:text-[3rem] font-semibold tracking-[-0.035em] leading-[1.06] text-[var(--obsidian-ink)]">
                  Why passive streak apps stall at B1.
                </h2>
                <p className="text-[15px] leading-relaxed text-[var(--obsidian-muted)] max-w-[44ch]">
                  Recognizing multiple-choice words is passive memory. Fluency happens when you
                  retrieve English under real listening speed and time pressure.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-[20px] bg-[var(--obsidian-card)] border border-[var(--obsidian-border)] p-6 space-y-3">
                  <p className="text-xs font-semibold text-[var(--obsidian-muted)]">
                    Passive flashcard apps
                  </p>
                  <ul className="space-y-2.5 text-[13px] text-[var(--obsidian-muted)]">
                    <li>Always-on translated subtitles</li>
                    <li>Single-word tap quizzes</li>
                    <li>Accent-reduction stigma</li>
                    <li>Mascot streaks &amp; hearts</li>
                  </ul>
                </div>

                <div className="rounded-[20px] bg-[var(--obsidian-card)] border border-[#8A4D45] p-6 space-y-3">
                  <p className="text-xs font-semibold text-[#FF9D8A]">Cadence output coach</p>
                  <ul className="space-y-2.5 text-[13px] text-[var(--obsidian-ink)]">
                    <li>Subtitles locked off until decode</li>
                    <li>Live REC &amp; 20s anti-translation sprints</li>
                    <li>Accent-neutral clarity rubric</li>
                    <li>FR · AR · DZ transfer memory</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Unified CEFR A1–C2 Multi-Skill Ladder */}
            <div
              id="cefr"
              className="scroll-mt-24 rounded-[24px] bg-[var(--obsidian-card)] border border-[var(--obsidian-border)] p-6 sm:p-8 space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-display text-[1.5rem] sm:text-[1.75rem] font-semibold tracking-[-0.025em]">
                    Unified CEFR A1–C2 Multi-Skill Ladder
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--obsidian-muted)]">
                    Each output skill progresses on its own independent rail.
                  </p>
                </div>
                <span className="font-mono-metric text-[11px] tracking-[0.12em] text-[var(--obsidian-muted)]">
                  A1 · A2 · B1 · B2 · C1 · C2
                </span>
              </div>

              <div className="space-y-4">
                {CEFR_LADDER.map((row) => (
                  <div
                    key={row.skill}
                    className="grid grid-cols-[88px_1fr_76px] sm:grid-cols-[120px_1fr_90px] items-center gap-4 text-xs sm:text-sm"
                  >
                    <span className="font-medium text-[var(--obsidian-ink)]">{row.skill}</span>
                    <div className="h-2.5 rounded-full bg-[#45526E] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${row.score}%`,
                          backgroundColor: row.color === '#FF4D2D' ? '#FF5232' : '#F8F9FB',
                        }}
                      />
                    </div>
                    <span
                      className="font-mono-metric text-xs font-semibold text-right"
                      style={{ color: row.color === '#FF4D2D' ? '#FF9D8A' : '#F8F9FB' }}
                    >
                      {row.tier} · {row.score}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Interactive FR / AR / DZ Transfer Lab */}
        <section
          id="transfers"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-8 sm:space-y-10"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-[540px]">
              <h2 className="font-display text-[2rem] sm:text-[2.85rem] font-semibold tracking-[-0.035em] leading-[1.06]">
                Calibrated for French, Arabic, and Darja speakers.
              </h2>
              <p className="text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Cadence remembers your recurring L1 transfer habits and turns them into crisp native
                rewrites inside every daily session.
              </p>
            </div>

            <div
              role="group"
              aria-label="Choose source language transfer examples"
              className="inline-flex flex-wrap gap-1.5 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)] w-fit"
            >
              {(
                [
                  { id: 'fr', label: 'FR · French' },
                  { id: 'ar', label: 'AR · Arabic' },
                  { id: 'dz', label: 'DZ · Darja' },
                ] as const
              ).map((lang) => {
                const active = activeL1 === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveL1(lang.id)}
                    className={cn(
                      'min-h-[36px] px-4 rounded-full font-mono-metric text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap',
                      active
                        ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                    )}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {TRANSFER_LAB[activeL1].map((item) => (
              <div
                key={item.wrong}
                className="rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-6 space-y-3"
              >
                <p className="text-xs font-semibold text-[var(--on-vermilion-soft)]">
                  {item.category}
                </p>
                <p className="text-[15px] font-semibold leading-snug">
                  <del className="text-[var(--on-danger-soft)] mr-1.5">{item.wrong}</del>
                  <span className="text-[var(--ink-tertiary)] mr-1.5">→</span>
                  <ins className="text-[var(--on-positive-soft)] no-underline">{item.right}</ins>
                </p>
                <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                  {item.note}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Embedded Auth Studio Conversion Card */}
        <section
          id="auth-studio"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-20 sm:pb-24"
        >
          {authSlot}
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[var(--ink-tertiary)]">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
              Cadence
            </span>
            <span>Adult English output school</span>
          </div>
          <nav className="flex flex-wrap items-center gap-5 font-medium" aria-label="Footer">
            <a href="#method" className="hover:text-[var(--ink-primary)] transition-colors">
              Method
            </a>
            <a href="#studios" className="hover:text-[var(--ink-primary)] transition-colors">
              4 Studios
            </a>
            <a href="#cefr" className="hover:text-[var(--ink-primary)] transition-colors">
              CEFR Ladder
            </a>
            <a href="#transfers" className="hover:text-[var(--ink-primary)] transition-colors">
              FR / AR / DZ Lab
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
