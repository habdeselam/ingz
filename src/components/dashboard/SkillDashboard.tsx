import { Headphones, Mic, PenLine, Zap } from 'lucide-react';
import { useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { SkillType } from '../../domain/types';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { DailySessionRunner } from '../session/DailySessionRunner';
import { LevelUpBanner } from './LevelUpBanner';

const SKILL_META: Record<SkillType, { icon: typeof Headphones; subtitle: string; cta: string }> = {
  listening: {
    icon: Headphones,
    subtitle: '45–90s real YouTube clips, subtitles hidden, WPM + slang verified.',
    cta: 'Open Listening',
  },
  speaking: {
    icon: Mic,
    subtitle: 'Filler & pause tracking, accent-neutral score, native rewrite shadowing.',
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

  const handleOpenSkill = (skill: SkillType) => {
    setPracticeTab(skill as PracticeTab);
    setRoute('practice');
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">
            {profile?.displayName ? `${profile.displayName}'s output profile` : 'Output profile'}
          </h1>
          <p className="text-sm mt-1 max-w-[60ch]" style={{ color: 'var(--ink-secondary)' }}>
            Each skill is graded independently from A1 to C2. Re-tests unlock every 10–15 completed
            sessions to verify real gains.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRoute('placement')}
          className={profile?.placementCompleted ? 'btn-secondary' : 'btn-primary'}
        >
          {profile?.placementCompleted ? 'Retake placement test' : 'Start placement test'}
        </button>
      </header>

      <LevelUpBanner dueSkills={dueSkills} onStartRetest={(skill) => setRetestSkill(skill)} />

      <DailySessionRunner
        activeRetestSkill={retestSkill}
        onClearRetest={() => setRetestSkill(null)}
      />

      <section aria-label="Independent skill CEFR levels" className="grid gap-4 sm:grid-cols-2">
        {skills.map((item) => {
          const meta = SKILL_META[item.skill];
          const Icon = meta.icon;
          const progressPct = Math.min(
            100,
            Math.round((item.sessionsSinceRetest / item.retestThreshold) * 100),
          );

          return (
            <article
              key={item.skill}
              className="surface-card p-5 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--ink-primary)' }}
                      aria-hidden="true"
                    >
                      <Icon size={18} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h2 className="text-base font-semibold tracking-tight">
                        {SKILL_LABELS[item.skill]}
                      </h2>
                      <p
                        className="text-xs font-mono-metric"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        Score {Math.round(item.numericScore)}/100
                      </p>
                    </div>
                  </div>
                  <CefrBadge level={item.cefrLevel} />
                </div>

                <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {meta.subtitle}
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span style={{ color: 'var(--ink-secondary)' }}>
                      Progress to level-up re-test
                    </span>
                    <span className="font-mono-metric" style={{ color: 'var(--ink-primary)' }}>
                      {item.sessionsSinceRetest}/{item.retestThreshold}
                    </span>
                  </div>
                  <div
                    className="h-1.5 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--bg-inset)' }}
                    role="progressbar"
                    aria-valuenow={item.sessionsSinceRetest}
                    aria-valuemin={0}
                    aria-valuemax={item.retestThreshold}
                    aria-label={`${SKILL_LABELS[item.skill]} sessions until re-test`}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenSkill(item.skill)}
                  className="btn-secondary w-full"
                >
                  {meta.cta}
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
