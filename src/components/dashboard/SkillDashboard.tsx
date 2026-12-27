import { ArrowRight, Headphones, Mic, PenLine, SlidersHorizontal, Zap } from 'lucide-react';
import { useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { SkillType } from '../../domain/types';
import { cn } from '../../lib/utils';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { DailySessionRunner } from '../session/DailySessionRunner';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Progress } from '../ui/progress';
import { LevelUpBanner } from './LevelUpBanner';

const SKILL_META: Record<SkillType, { icon: typeof Headphones; subtitle: string }> = {
  listening: {
    icon: Headphones,
    subtitle: 'Subtitle-free 45–90s human clips with implicit comprehension checks.',
  },
  speaking: {
    icon: Mic,
    subtitle: 'Accent-neutral voice rubric with filler annotation and shadow playback.',
  },
  thinking: {
    icon: Zap,
    subtitle: 'Timed anti-translation drills measuring start latency and reflexes.',
  },
  writing: {
    icon: PenLine,
    subtitle: 'Three-tone rewrites with inline diffs and French, Arabic, and Darja notes.',
  },
};

export function SkillDashboard() {
  const { profile, skills, setRoute, setPracticeTab } = useApp();
  const [retestSkill, setRetestSkill] = useState<SkillType | null>(null);
  const dueSkills = skills.filter((row) => row.sessionsSinceRetest >= row.retestThreshold);

  const avgScore =
    skills.length > 0
      ? Math.round(skills.reduce((sum, item) => sum + item.numericScore, 0) / skills.length)
      : 0;
  const minSessionsRemaining =
    skills.length > 0
      ? Math.min(
          ...skills.map((item) => Math.max(0, item.retestThreshold - item.sessionsSinceRetest)),
        )
      : 12;
  const placementDone = Boolean(profile?.placementCompleted);

  const focusSkill =
    skills.length > 0
      ? skills.reduce((lowest, current) =>
          current.numericScore < lowest.numericScore ? current : lowest,
        ).skill
      : null;

  const tierSummary = (() => {
    const counts = new Map<string, number>();
    for (const s of skills) {
      counts.set(s.cefrLevel, (counts.get(s.cefrLevel) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([lvl, cnt]) => `${cnt} ${lvl}`)
      .join(' · ');
  })();

  const handleOpenSkill = (skill: SkillType) => {
    setPracticeTab(skill as PracticeTab);
    setRoute('practice');
  };

  return (
    <div className="space-y-6 surface-enter">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em] leading-tight">
            {profile?.displayName ? `${profile.displayName}'s output profile` : 'Output profile'}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
            Independent A1–C2 CEFR diagnostics across four real-time output skills.
          </p>
        </div>

        <Button
          variant={placementDone ? 'secondary' : 'default'}
          onClick={() => setRoute('placement')}
          className="w-full sm:w-auto shrink-0"
        >
          <SlidersHorizontal size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>{placementDone ? 'Retake placement test' : 'Start placement test'}</span>
        </Button>
      </header>

      {/* Hairline 3-Column Metrics Strip */}
      <section
        aria-label="Output summary"
        className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-[var(--radius-card)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--surface-shadow)]"
      >
        <div className="px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-1.5 min-w-0">
          <p className="text-xs text-[var(--ink-secondary)] truncate">Avg score /100</p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="font-mono-metric text-xl sm:text-2xl font-semibold tracking-tight leading-none">
              {avgScore}
            </p>
            <span className="hidden sm:inline font-mono-metric text-[11px] text-[var(--on-accent-soft)]">
              CEFR avg
            </span>
          </div>
        </div>
        <div className="px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-1.5 min-w-0">
          <p className="text-xs text-[var(--ink-secondary)] truncate">Skills</p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="font-mono-metric text-xl sm:text-2xl font-semibold tracking-tight leading-none">
              {skills.length || 4}
            </p>
            {tierSummary ? (
              <span className="hidden sm:inline font-mono-metric text-[11px] text-[var(--ink-tertiary)] truncate">
                {tierSummary}
              </span>
            ) : null}
          </div>
        </div>
        <div className="px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-1.5 min-w-0">
          <p className="text-xs text-[var(--ink-secondary)] truncate">Next re-test</p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="font-mono-metric text-xl sm:text-2xl font-semibold tracking-tight leading-none">
              {dueSkills.length > 0 ? (
                <span className="text-[var(--on-accent-soft)]">Ready</span>
              ) : (
                <>
                  {minSessionsRemaining}
                  <span className="text-xs font-normal text-[var(--ink-tertiary)]"> left</span>
                </>
              )}
            </p>
            <span className="hidden sm:inline text-[11px] text-[var(--ink-tertiary)] truncate">
              {dueSkills.length > 0 ? `${dueSkills.length} unlocked` : 'Every 10–15'}
            </span>
          </div>
        </div>
      </section>

      <LevelUpBanner dueSkills={dueSkills} onStartRetest={(skill) => setRetestSkill(skill)} />

      <DailySessionRunner
        activeRetestSkill={retestSkill}
        onClearRetest={() => setRetestSkill(null)}
        isPrimary={placementDone}
      />

      {/* 2x2 Independent CEFR Skill Cards */}
      <section aria-label="Independent skill CEFR levels" className="grid gap-4 sm:grid-cols-2">
        {skills.map((item) => {
          const meta = SKILL_META[item.skill];
          const Icon = meta.icon;
          const isFocus = focusSkill === item.skill;

          return (
            <button
              key={item.skill}
              type="button"
              onClick={() => handleOpenSkill(item.skill)}
              className={cn(
                'group w-full h-full text-left rounded-[var(--radius-card)] border shadow-[var(--surface-shadow)] p-5 flex flex-col justify-between gap-5 cursor-pointer transition-[border-color,background-color] duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                isFocus
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] hover:border-[var(--accent)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
              )}
            >
              <div className="w-full space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border',
                        isFocus
                          ? 'border-[var(--accent-border)] bg-[var(--bg-surface)] text-[var(--on-accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]',
                      )}
                      aria-hidden="true"
                    >
                      <Icon size={17} strokeWidth={1.75} />
                    </span>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h2 className="text-[15px] font-semibold tracking-[-0.015em] leading-tight">
                        {SKILL_LABELS[item.skill]}
                      </h2>
                      {isFocus ? (
                        <Badge variant="solidAccent" className="text-[11px] px-2 py-0.5">
                          Focus next
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'font-mono-metric text-xl font-semibold tracking-tight leading-none',
                        isFocus ? 'text-[var(--on-accent-soft)]' : 'text-[var(--ink-primary)]',
                      )}
                    >
                      {Math.round(item.numericScore)}
                    </span>
                    <CefrBadge
                      level={item.cefrLevel}
                      size="sm"
                      className={isFocus ? 'bg-[var(--bg-surface)]' : undefined}
                    />
                  </div>
                </div>

                <p
                  className={cn(
                    'text-sm leading-relaxed',
                    isFocus ? 'text-[var(--ink-primary)]/85' : 'text-[var(--ink-secondary)]',
                  )}
                >
                  {meta.subtitle}
                </p>
              </div>

              <div className="w-full space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={cn(
                      'font-mono-metric',
                      isFocus ? 'text-[var(--on-accent-soft)]' : 'text-[var(--ink-tertiary)]',
                    )}
                  >
                    Re-test progress {item.sessionsSinceRetest}/{item.retestThreshold}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 font-medium transition-transform duration-100 group-hover:translate-x-0.5',
                      isFocus ? 'text-[var(--on-accent-soft)]' : 'text-[var(--on-accent-soft)]',
                    )}
                  >
                    <span>Open</span>
                    <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
                <Progress
                  value={item.sessionsSinceRetest}
                  max={item.retestThreshold}
                  className={isFocus ? 'bg-[var(--bg-surface)]/80' : undefined}
                  aria-label={`${SKILL_LABELS[item.skill]} sessions until re-test`}
                />
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
