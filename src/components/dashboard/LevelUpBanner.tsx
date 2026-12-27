import { ArrowUpRight } from 'lucide-react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { SkillLevel, SkillType } from '../../domain/types';
import { Button } from '../ui/button';

interface LevelUpBannerProps {
  dueSkills: SkillLevel[];
  onStartRetest: (skill: SkillType) => void;
}

export function LevelUpBanner({ dueSkills, onStartRetest }: LevelUpBannerProps) {
  if (dueSkills.length === 0) return null;

  return (
    <section
      aria-label="Level-up re-test ready"
      className="px-4 py-3.5 sm:px-5 rounded-[var(--radius-card)] border border-[var(--accent-border)] bg-[var(--accent-soft)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-[var(--on-accent-soft)]">
          Level-up re-test unlocked
        </p>
        <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
          You hit your session threshold for{' '}
          {dueSkills.map((s) => `${SKILL_LABELS[s.skill]} (${s.cefrLevel})`).join(', ')}. Take a
          short EVAL_MODEL check to confirm promotion.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        {dueSkills.map((row) => (
          <Button key={row.skill} size="sm" onClick={() => onStartRetest(row.skill)}>
            <span>Test {SKILL_LABELS[row.skill]}</span>
            <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        ))}
      </div>
    </section>
  );
}
