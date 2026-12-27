import { ArrowRight, LogOut, Moon, ShieldCheck, SlidersHorizontal, Sun } from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { SkillDashboard } from './components/dashboard/SkillDashboard';
import { AppShell } from './components/layout/AppShell';
import { ListeningStudio } from './components/listening/ListeningStudio';
import { PlacementFlow } from './components/placement/PlacementFlow';
import { SpeakingThinkingStudio } from './components/practice/SpeakingThinkingStudio';
import { Badge } from './components/ui/badge';
import { BrandMark } from './components/ui/brand-mark';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { SkillProgressRing } from './components/ui/gauges';
import { Progress } from './components/ui/progress';
import { WeaknessDrillQueue } from './components/weaknesses/WeaknessDrillQueue';
import { WritingStudio } from './components/writing/WritingStudio';
import { SKILL_LABELS } from './domain/cefr';
import type { SkillType } from './domain/types';
import { AppProvider, useApp, type PracticeTab } from './state/AppContext';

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

const SKILL_RING_COLOR: Record<SkillType, string> = {
  listening: 'var(--vermilion)',
  speaking: 'var(--ink-primary)',
  thinking: 'var(--vermilion)',
  writing: 'var(--status-positive)',
};

const L1_CALIBRATION_NOTES: Record<string, { code: string; focus: string; example: string }> = {
  arabic: {
    code: 'AR',
    focus: 'Definite articles, copula verbs, and time prepositions',
    example: 'the life → life · I am agree → I agree',
  },
  darja: {
    code: 'DZ',
    focus: 'Everyday verb frames and light-verb calques',
    example: 'do a delay → push it back · close the light → turn off',
  },
  french: {
    code: 'FR',
    focus: 'Preposition transfers, faire collocations, and false friends',
    example: 'depends of → depends on · actually → currently',
  },
};

function getInitials(name?: string): string {
  const cleaned = (name ?? 'Learner').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function ProfileView() {
  const {
    profile,
    skills,
    signOut,
    isOfflineMode,
    theme,
    toggleTheme,
    setRoute,
    setPracticeTab,
    updateInterests,
  } = useApp();

  const activeInterests = profile?.interests ?? [];
  const interestChoices = Array.from(new Set([...INTEREST_OPTIONS, ...activeInterests]));
  const nativeLanguages = profile?.nativeLanguages ?? ['arabic', 'darja', 'french'];

  const handleToggleInterest = (topic: string) => {
    const exists = activeInterests.includes(topic);
    if (exists && activeInterests.length <= 1) return;
    const next = exists
      ? activeInterests.filter((item) => item !== topic)
      : [...activeInterests, topic];
    void updateInterests(next);
  };

  return (
    <div className="space-y-6">
      {/* Full-Width Soft Mist-Slate Identity Banner */}
      <section className="rounded-[26px] bg-[var(--bg-featured)] border border-[var(--border-featured)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
          <div
            className="flex h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 items-center justify-center rounded-[20px] bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] font-mono-metric text-xl font-semibold shadow-sm"
            aria-hidden="true"
          >
            {getInitials(profile?.displayName)}
          </div>
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
                Account &amp; language track
              </p>
              <Badge variant={isOfflineMode ? 'vermilion' : 'positive'}>
                {isOfflineMode ? 'Offline demo' : 'Connected'}
              </Badge>
            </div>
            <h1 className="font-display text-[2rem] sm:text-[2.5rem] font-semibold tracking-[-0.032em] leading-[1.05] text-[var(--ink-primary)] truncate">
              {profile?.displayName ?? 'Learner profile'}
            </h1>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {skills.map((item) => (
                <span
                  key={item.skill}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] font-mono-metric text-[11px] font-semibold text-[var(--ink-primary)]"
                >
                  <span className="font-sans font-medium text-[var(--ink-secondary)]">
                    {SKILL_LABELS[item.skill]}
                  </span>
                  <span>{item.cefrLevel}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button variant="secondary" onClick={() => setRoute('placement')}>
            <SlidersHorizontal size={14} strokeWidth={2} aria-hidden="true" />
            <span>Retake placement</span>
          </Button>
          <Button variant="outline" onClick={() => void signOut()}>
            <LogOut size={14} strokeWidth={2} aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </section>

      {/* 2-Column Editorial Dossier Grid */}
      <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr] items-start">
        <div className="space-y-6 min-w-0">
          {/* Independent CEFR Profile Card */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="font-display text-[1.45rem] font-semibold tracking-[-0.025em]">
                Independent CEFR profile
              </CardTitle>
              <CardDescription>
                Open any studio directly to continue building sessions toward your next re-test.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3.5 sm:grid-cols-2">
              {skills.map((item) => (
                <button
                  key={item.skill}
                  type="button"
                  onClick={() => {
                    setPracticeTab(item.skill as PracticeTab);
                    setRoute('practice');
                  }}
                  className="group text-left rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] hover:border-[var(--border-strong)] p-4 flex flex-col gap-3 cursor-pointer transition-all duration-150 hover:-translate-y-[1px]"
                >
                  <div className="flex items-center gap-3.5">
                    <SkillProgressRing
                      value={item.numericScore}
                      size={56}
                      strokeWidth={5.5}
                      color={SKILL_RING_COLOR[item.skill]}
                      trackColor="var(--border-hairline)"
                    >
                      <span className="font-mono-metric text-xs font-semibold">
                        {item.cefrLevel}
                      </span>
                    </SkillProgressRing>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[var(--ink-primary)]">
                        {SKILL_LABELS[item.skill]}
                      </p>
                      <p className="font-mono-metric text-xs text-[var(--ink-secondary)]">
                        {Math.round(item.numericScore)}/100 · {item.sessionsSinceRetest}/
                        {item.retestThreshold}
                      </p>
                    </div>
                    <ArrowRight
                      size={15}
                      className="text-[var(--ink-tertiary)] group-hover:text-[var(--ink-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <Progress
                    value={item.sessionsSinceRetest}
                    max={item.retestThreshold}
                    indicatorColor={SKILL_RING_COLOR[item.skill]}
                    aria-label={`${SKILL_LABELS[item.skill]} progress toward re-test`}
                  />
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Interactive Prompt Interests Selector */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="font-display text-[1.45rem] font-semibold tracking-[-0.025em]">
                  Active prompt interests
                </CardTitle>
                <Badge variant="outline" className="font-mono-metric">
                  {activeInterests.length} selected
                </Badge>
              </div>
              <CardDescription>
                Toggle topics to steer daily Speaking, Thinking, Writing, and Listening prompts.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {interestChoices.map((topic) => {
                const selected = activeInterests.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleToggleInterest(topic)}
                    className={
                      selected
                        ? 'min-h-[38px] px-4 rounded-full text-xs font-semibold capitalize cursor-pointer border bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border-[var(--obsidian-canvas)] dark:bg-[#f6f7fa] dark:text-[#151a25] transition-colors'
                        : 'min-h-[38px] px-4 rounded-full text-xs font-semibold capitalize cursor-pointer border bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] transition-colors'
                    }
                  >
                    {topic}
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 min-w-0">
          {/* L1 Transfer Calibration Card */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="font-display text-[1.45rem] font-semibold tracking-[-0.025em]">
                L1 transfer calibration
              </CardTitle>
              <CardDescription>
                Recurring interference habits Cadence monitors across your sessions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {nativeLanguages.map((lang) => {
                const key = lang.toLowerCase();
                const info = L1_CALIBRATION_NOTES[key] ?? {
                  code: lang.slice(0, 2).toUpperCase(),
                  focus: 'Prepositions, phrasing, and literal syntax transfer',
                  example: 'Tracked automatically in Writing & Speaking',
                };
                return (
                  <div
                    key={lang}
                    className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 flex items-start gap-3.5"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--vermilion-soft)] text-[var(--on-vermilion-soft)] font-mono-metric text-xs font-bold">
                      {info.code}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-bold capitalize text-[var(--ink-primary)]">
                        {lang}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {info.focus}
                      </p>
                      <p className="font-mono-metric text-[11px] text-[var(--ink-tertiary)]">
                        {info.example}
                      </p>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Studio Preferences & Privacy Card */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="font-display text-[1.45rem] font-semibold tracking-[-0.025em]">
                Studio preferences &amp; privacy
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="surface-inset p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">Appearance</p>
                  <p className="text-xs text-[var(--ink-secondary)] capitalize">
                    {theme === 'light' ? 'Gallery chalk light' : 'Velvet slate dark'}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={toggleTheme}>
                  {theme === 'light' ? (
                    <Moon size={14} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Sun size={14} strokeWidth={2} aria-hidden="true" />
                  )}
                  <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
                </Button>
              </div>

              <div className="surface-inset p-4 flex items-start gap-3">
                <ShieldCheck
                  size={18}
                  className="text-[var(--vermilion)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">
                    0% accent penalty · Private sync
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {isOfflineMode
                      ? 'Running locally with offline mock adapters. Progress stays on this device.'
                      : 'Synced with your private Cadence account and protected by Row-Level Security.'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const { profile, isLoading, route, practiceTab } = useApp();

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-[var(--ink-secondary)]">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
            Cadence
          </span>
        </div>
        <p className="text-xs font-medium">Loading Cadence...</p>
      </div>
    );
  }

  if (!profile) {
    return <AuthScreen />;
  }

  return (
    <AppShell>
      {route === 'dashboard' ? <SkillDashboard /> : null}
      {route === 'placement' ? <PlacementFlow /> : null}
      {route === 'practice' ? (
        practiceTab === 'speaking' || practiceTab === 'thinking' ? (
          <SpeakingThinkingStudio initialMode={practiceTab} />
        ) : practiceTab === 'writing' ? (
          <WritingStudio />
        ) : (
          <ListeningStudio />
        )
      ) : null}
      {route === 'weaknesses' ? <WeaknessDrillQueue /> : null}
      {route === 'profile' ? <ProfileView /> : null}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
