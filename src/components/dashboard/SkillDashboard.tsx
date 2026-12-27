import { ArrowRight, Headphones, Mic, PenLine, SlidersHorizontal, Zap } from 'lucide-react';
import { useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { SkillType } from '../../domain/types';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { DailySessionRunner } from '../session/DailySessionRunner';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { FluencyArcGauge, SkillProgressRing } from '../ui/gauges';
import { Progress } from '../ui/progress';
import { LevelUpBanner } from './LevelUpBanner';

const SKILL_META: Record<
  SkillType,
  {
    icon: typeof Headphones;
    subtitle: string;
    color: string;
    bg: string;
    border: string;
  }
> = {
  listening: {
    icon: Headphones,
    subtitle: 'Real 45–90s YouTube clips with captions locked off until submit.',
    color: 'var(--skill-listening)',
    bg: 'var(--skill-listening-bg)',
    border: 'var(--skill-listening-border)',
  },
  speaking: {
    icon: Mic,
    subtitle: 'Accent-neutral feedback, filler highlights, and shadow audio.',
    color: 'var(--skill-speaking)',
    bg: 'var(--skill-speaking-bg)',
    border: 'var(--skill-speaking-border)',
  },
  thinking: {
    icon: Zap,
    subtitle: 'Timed anti-translation sprints measuring your instant reflexes.',
    color: 'var(--skill-thinking)',
    bg: 'var(--skill-thinking-bg)',
    border: 'var(--skill-thinking-border)',
  },
  writing: {
    icon: PenLine,
    subtitle: 'Three native tones with inline diffs and L1 transfer notes.',
    color: 'var(--skill-writing)',
    bg: 'var(--skill-writing-bg)',
    border: 'var(--skill-writing-border)',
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
    <div className="space-y-6">
      {/* Top Bento Command Row: Greeting + Ratio Bars | Preply Fluency Arc Gauge */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.48fr_0.52fr] gap-5">
        <Card className="overflow-hidden">
          <CardContent className="p-6 sm:p-7 h-full flex flex-col justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="space-y-1.5">
                <h1 className="text-[1.9rem] sm:text-[2.25rem] font-extrabold tracking-[-0.035em] leading-[1.08]">
                  {profile?.displayName
                    ? `${profile.displayName}'s output profile`
                    : 'Output profile'}
                </h1>
                <p className="text-sm text-[var(--ink-secondary)] max-w-[46ch]">
                  Every skill is graded independently from A1 to C2. Re-tests unlock every 10–15
                  sessions to lock in real gains.
                </p>
              </div>

              <Button
                variant={placementDone ? 'secondary' : 'default'}
                onClick={() => setRoute('placement')}
                className="w-full sm:w-auto shrink-0"
              >
                <SlidersHorizontal size={15} strokeWidth={2} aria-hidden="true" />
                <span>{placementDone ? 'Retake placement test' : 'Start placement test'}</span>
              </Button>
            </div>

            {/* Preply-Style Horizontal Output Ratio Bars */}
            <div className="grid gap-3 sm:grid-cols-2 pt-1">
              {skills.map((item) => {
                const meta = SKILL_META[item.skill];
                return (
                  <div key={item.skill} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--ink-primary)]">
                        {SKILL_LABELS[item.skill]}
                      </span>
                      <span className="font-mono-metric font-bold text-[var(--ink-secondary)]">
                        {Math.round(item.numericScore)}% · {item.cefrLevel}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--bg-inset)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(8, Math.round(item.numericScore))}%`,
                          backgroundColor: meta.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardContent className="p-6 h-full flex flex-col items-center justify-between gap-4 text-center">
            <p className="text-xs font-bold text-[var(--ink-secondary)]">Overall output score</p>
            <FluencyArcGauge value={avgScore} label="Avg / 100" size={184} />
            <div className="flex flex-wrap items-center justify-center gap-2">
              {tierSummary ? (
                <Badge variant="secondary" className="font-mono-metric">
                  {tierSummary}
                </Badge>
              ) : null}
              <Badge variant={dueSkills.length > 0 ? 'solidAccent' : 'accent'}>
                {dueSkills.length > 0 ? 'Re-test ready' : `${minSessionsRemaining} left`}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </section>

      <LevelUpBanner dueSkills={dueSkills} onStartRetest={(skill) => setRetestSkill(skill)} />

      <DailySessionRunner
        activeRetestSkill={retestSkill}
        onClearRetest={() => setRetestSkill(null)}
        isPrimary={placementDone}
      />

      {/* Asymmetric Spotlight + 3 Skill Bento Cards */}
      <section aria-label="Independent skill CEFR levels" className="grid gap-5 md:grid-cols-2">
        {skills.map((item) => {
          const meta = SKILL_META[item.skill];
          const Icon = meta.icon;
          const isFocus = focusSkill === item.skill;

          if (isFocus) {
            return (
              <button
                key={item.skill}
                type="button"
                onClick={() => handleOpenSkill(item.skill)}
                className="group w-full h-full text-left rounded-[var(--radius-card)] bg-[#1d4ed8] dark:bg-[#1e40af] text-white border border-transparent shadow-[0_20px_42px_-16px_rgba(29,78,216,0.58)] p-6 flex flex-col justify-between gap-6 cursor-pointer transition-transform duration-150 hover:-translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <div className="w-full flex items-start justify-between gap-4">
                  <div className="space-y-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#1d4ed8] text-[11px] font-extrabold">
                      Focus next
                    </span>
                    <h2 className="text-2xl font-extrabold tracking-[-0.025em] leading-tight">
                      {SKILL_LABELS[item.skill]}
                    </h2>
                    <p className="text-sm text-white/85 leading-relaxed max-w-[34ch]">
                      {meta.subtitle}
                    </p>
                  </div>

                  <SkillProgressRing
                    value={item.numericScore}
                    size={76}
                    strokeWidth={7}
                    color="#ffffff"
                    trackColor="rgba(255,255,255,0.22)"
                  >
                    <span className="font-mono-metric text-base font-extrabold text-white">
                      {item.cefrLevel}
                    </span>
                  </SkillProgressRing>
                </div>

                <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="space-y-1">
                    <p className="font-mono-metric text-2xl font-extrabold leading-none">
                      {Math.round(item.numericScore)}
                      <span className="text-xs font-medium text-white/75">/100</span>
                    </p>
                    <p className="font-mono-metric text-[11px] text-white/80">
                      Re-test {item.sessionsSinceRetest}/{item.retestThreshold}
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-full bg-white text-[#0b132b] text-sm font-bold shadow-sm group-hover:scale-[1.02] transition-transform">
                    <span>Open studio</span>
                    <ArrowRight size={15} strokeWidth={2.25} aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          }

          return (
            <button
              key={item.skill}
              type="button"
              onClick={() => handleOpenSkill(item.skill)}
              className="group w-full h-full text-left rounded-[var(--radius-card)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--surface-shadow)] p-6 flex flex-col justify-between gap-5 cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] hover:-translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <div className="w-full flex items-start justify-between gap-4">
                <div className="space-y-2.5 min-w-0">
                  <span
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border"
                    style={{
                      color: meta.color,
                      backgroundColor: meta.bg,
                      borderColor: meta.border,
                    }}
                    aria-hidden="true"
                  >
                    <Icon size={19} strokeWidth={2} />
                  </span>
                  <div>
                    <h2 className="text-xl font-extrabold tracking-[-0.025em] leading-tight">
                      {SKILL_LABELS[item.skill]}
                    </h2>
                    <p className="text-sm text-[var(--ink-secondary)] leading-relaxed mt-1">
                      {meta.subtitle}
                    </p>
                  </div>
                </div>

                <SkillProgressRing
                  value={item.numericScore}
                  size={70}
                  strokeWidth={6}
                  color={meta.color}
                  trackColor="var(--bg-inset)"
                >
                  <span className="font-mono-metric text-sm font-extrabold text-[var(--ink-primary)]">
                    {item.cefrLevel}
                  </span>
                </SkillProgressRing>
              </div>

              <div className="w-full space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-metric font-bold text-[var(--ink-primary)]">
                    Score {Math.round(item.numericScore)}/100{' '}
                    <span className="text-[var(--ink-tertiary)] font-medium">
                      · Re-test {item.sessionsSinceRetest}/{item.retestThreshold}
                    </span>
                  </span>
                  <span
                    className="inline-flex items-center gap-1 font-bold transition-transform group-hover:translate-x-0.5"
                    style={{ color: meta.color }}
                  >
                    <span>Open</span>
                    <ArrowRight size={14} strokeWidth={2.25} aria-hidden="true" />
                  </span>
                </div>
                <Progress
                  value={item.sessionsSinceRetest}
                  max={item.retestThreshold}
                  indicatorColor={meta.color}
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
