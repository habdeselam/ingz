import { ChevronRight, Headphones, Mic, PenLine, Zap } from 'lucide-react';
import { useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { SkillType } from '../../domain/types';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { DailySessionRunner } from '../session/DailySessionRunner';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Progress } from '../ui/progress';
import { LevelUpBanner } from './LevelUpBanner';

const SKILL_META: Record<SkillType, { icon: typeof Headphones; subtitle: string; cta: string }> = {
  listening: {
    icon: Headphones,
    subtitle: '45–90s real YouTube clips, subtitles hidden, WPM and slang verified.',
    cta: 'Open Listening',
  },
  speaking: {
    icon: Mic,
    subtitle: 'Filler and pause tracking, accent-neutral score, native rewrite shadowing.',
    cta: 'Open Speaking',
  },
  thinking: {
    icon: Zap,
    subtitle: 'Short countdown drills measuring response latency to break L1 translation.',
    cta: 'Open Thinking',
  },
  writing: {
    icon: PenLine,
    subtitle: 'Inline word diffs, 3 tone toggles, and French/Arabic/Darja transfer flags.',
    cta: 'Open Writing',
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

          return (
            <Card
              key={item.skill}
              className="flex flex-col justify-between transition-[border-color] duration-150 hover:border-[var(--border-strong)]"
            >
              <CardContent className="p-4 sm:p-5 flex flex-col justify-between gap-4 h-full">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--ink-primary)]"
                        aria-hidden="true"
                      >
                        <Icon size={17} strokeWidth={1.75} />
                      </span>
                      <div>
                        <h2 className="text-base font-semibold tracking-[-0.015em] leading-tight">
                          {SKILL_LABELS[item.skill]}
                        </h2>
                        <p className="text-xs font-mono-metric text-[var(--ink-tertiary)] mt-0.5">
                          Score {Math.round(item.numericScore)}/100
                        </p>
                      </div>
                    </div>
                    <CefrBadge level={item.cefrLevel} size="md" />
                  </div>

                  <p className="text-sm leading-snug text-[var(--ink-secondary)]">
                    {meta.subtitle}
                  </p>
                </div>

                <div className="space-y-3 pt-0.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--ink-secondary)]">
                        Progress to level-up re-test
                      </span>
                      <span className="font-mono-metric text-[var(--ink-primary)]">
                        {item.sessionsSinceRetest}/{item.retestThreshold}
                      </span>
                    </div>
                    <Progress
                      value={item.sessionsSinceRetest}
                      max={item.retestThreshold}
                      aria-label={`${SKILL_LABELS[item.skill]} sessions until re-test`}
                    />
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenSkill(item.skill)}
                    className="w-full justify-between min-h-[40px]"
                  >
                    <span>{meta.cta}</span>
                    <ChevronRight
                      size={15}
                      strokeWidth={1.75}
                      className="text-[var(--ink-tertiary)]"
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
