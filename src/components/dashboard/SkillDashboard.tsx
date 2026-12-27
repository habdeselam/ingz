import { ChevronRight, Headphones, Mic, PenLine, Zap } from 'lucide-react';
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
    subtitle: '60s real YouTube clips with captions hidden by default.',
  },
  speaking: {
    icon: Mic,
    subtitle: 'Accent-neutral feedback with native rewrites to shadow.',
  },
  thinking: {
    icon: Zap,
    subtitle: 'Timed drills that break the habit of translating in your head.',
  },
  writing: {
    icon: PenLine,
    subtitle: 'Inline diffs that catch French/Arabic phrasing and tune your tone.',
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

  const handleOpenSkill = (skill: SkillType) => {
    setPracticeTab(skill as PracticeTab);
    setRoute('practice');
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[1.75rem] md:text-[1.95rem] font-semibold tracking-[-0.025em] leading-tight">
            {profile?.displayName ? `${profile.displayName}'s output profile` : 'Output profile'}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-[58ch]">
            Each skill is graded independently from A1 to C2. Re-tests unlock every 10–15 completed
            sessions to verify real gains.
          </p>
        </div>

        <Button
          variant={placementDone ? 'secondary' : 'default'}
          onClick={() => setRoute('placement')}
          className="shrink-0"
        >
          {placementDone ? 'Retake placement test' : 'Start placement test'}
        </Button>
      </header>

      {/* Baseline-Aligned Compact Metrics Strip */}
      <section
        aria-label="Output summary"
        className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-[var(--radius-card)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--surface-shadow)]"
      >
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col justify-between gap-1">
          <p className="text-xs text-[var(--ink-secondary)] whitespace-nowrap">Avg score</p>
          <p className="font-mono-metric text-xl sm:text-2xl font-semibold tracking-tight leading-none">
            {avgScore}
            <span className="text-xs font-normal text-[var(--ink-tertiary)]">/100</span>
          </p>
        </div>
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col justify-between gap-1">
          <p className="text-xs text-[var(--ink-secondary)] whitespace-nowrap">Skills</p>
          <p className="font-mono-metric text-xl sm:text-2xl font-semibold tracking-tight leading-none">
            {skills.length || 4}
          </p>
        </div>
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col justify-between gap-1">
          <p className="text-xs text-[var(--ink-secondary)] whitespace-nowrap">Next re-test</p>
          <p className="font-mono-metric text-xl sm:text-2xl font-semibold tracking-tight leading-none">
            {dueSkills.length > 0 ? (
              <span className="text-[var(--accent)]">Ready</span>
            ) : (
              <>
                {minSessionsRemaining}
                <span className="text-xs font-normal text-[var(--ink-tertiary)]"> left</span>
              </>
            )}
          </p>
        </div>
      </section>

      <LevelUpBanner dueSkills={dueSkills} onStartRetest={(skill) => setRetestSkill(skill)} />

      <DailySessionRunner
        activeRetestSkill={retestSkill}
        onClearRetest={() => setRetestSkill(null)}
        isPrimary={placementDone}
      />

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
                'group w-full h-full text-left rounded-[var(--radius-card)] border bg-[var(--bg-surface)] shadow-[var(--surface-shadow)] p-4 sm:p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,background-color] duration-150 hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                isFocus ? 'border-[var(--accent-border)]' : 'border-[var(--border-hairline)]',
              )}
            >
              <div className="w-full space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border transition-colors',
                        isFocus
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--ink-primary)]',
                      )}
                      aria-hidden="true"
                    >
                      <Icon size={17} strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold tracking-[-0.015em] leading-tight">
                        {SKILL_LABELS[item.skill]}
                      </h2>
                      <p className="text-xs font-mono-metric text-[var(--ink-tertiary)] mt-0.5">
                        Score {Math.round(item.numericScore)}/100
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isFocus ? (
                      <Badge variant="warning" className="text-[11px] px-2 py-0.5">
                        Focus next
                      </Badge>
                    ) : null}
                    <CefrBadge level={item.cefrLevel} size="md" />
                  </div>
                </div>

                <p className="text-sm leading-snug text-[var(--ink-secondary)]">{meta.subtitle}</p>
              </div>

              <div className="w-full space-y-2.5 pt-1">
                <Progress
                  value={item.sessionsSinceRetest}
                  max={item.retestThreshold}
                  aria-label={`${SKILL_LABELS[item.skill]} sessions until re-test`}
                />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--ink-tertiary)]">
                    Re-test progress{' '}
                    <span className="font-mono-metric text-[var(--ink-secondary)]">
                      {item.sessionsSinceRetest}/{item.retestThreshold}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-medium text-[var(--ink-secondary)] transition-colors group-hover:text-[var(--accent)]">
                    <span>Open</span>
                    <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
