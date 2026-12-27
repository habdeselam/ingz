import { ArrowUpRight } from 'lucide-react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { SkillLevel, SkillType } from '../../domain/types';

interface LevelUpBannerProps {
  dueSkills: SkillLevel[];
  onStartRetest: (skill: SkillType) => void;
}

export function LevelUpBanner({ dueSkills, onStartRetest }: LevelUpBannerProps) {
  if (dueSkills.length === 0) return null;

  return (
    <section
      aria-label="Level-up re-test ready"
      className="p-4 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      style={{
        backgroundColor: 'var(--accent-soft)',
        border: '1px solid var(--accent)',
      }}
    >
      <div>
        <p className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
          Level-up re-test unlocked
        </p>
        <p className="text-xs mt-0.5" style={{ color: 'var(--ink-primary)' }}>
          You hit your session threshold for{' '}
          {dueSkills.map((s) => `${SKILL_LABELS[s.skill]} (${s.cefrLevel})`).join(', ')}. Take a
          short EVAL_MODEL check to confirm promotion.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {dueSkills.map((row) => (
          <button
            key={row.skill}
            type="button"
            onClick={() => onStartRetest(row.skill)}
            className="btn-primary"
          >
            <span>Test {SKILL_LABELS[row.skill]}</span>
            <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
