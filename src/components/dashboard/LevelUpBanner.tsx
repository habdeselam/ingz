import { ArrowUpRight } from 'lucide-react';
import { formatCefrPlusLevel, SKILL_LABELS } from '../../domain/cefr';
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
      className="p-5 sm:p-6 rounded-[20px] border border-[var(--vermilion-border)] bg-[var(--vermilion-soft)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
    >
      <div className="space-y-1">
        <p className="text-sm font-bold text-[var(--on-vermilion-soft)]">
          Level-up re-test unlocked
        </p>
        <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
          Threshold reached for{' '}
          {dueSkills
            .map(
              (s) =>
                `${SKILL_LABELS[s.skill]} (${formatCefrPlusLevel(s.cefrLevel, s.numericScore)})`,
            )
            .join(', ')}
          . Complete a short EVAL_MODEL check to verify promotion.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        {dueSkills.map((row) => (
          <Button
            key={row.skill}
            variant="vermilion"
            size="sm"
            onClick={() => onStartRetest(row.skill)}
          >
            <span>Test {SKILL_LABELS[row.skill]}</span>
            <ArrowUpRight size={14} strokeWidth={2.25} aria-hidden="true" />
          </Button>
        ))}
      </div>
    </section>
  );
}
