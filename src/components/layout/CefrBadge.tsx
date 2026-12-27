import { CEFR_DESCRIPTIONS } from '../../domain/cefr';
import type { CefrLevel } from '../../domain/types';

interface CefrBadgeProps {
  level: CefrLevel;
  showDescription?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function CefrBadge({ level, showDescription = false, size = 'md' }: CefrBadgeProps) {
  const sizeClass =
    size === 'lg'
      ? 'px-3 py-1 text-base'
      : size === 'sm'
        ? 'px-2 py-0.5 text-xs'
        : 'px-2.5 py-1 text-sm';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-mono-metric font-semibold ${sizeClass}`}
      style={{
        backgroundColor: 'var(--accent-soft)',
        color: 'var(--accent)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <span>{level}</span>
      {showDescription ? (
        <span className="font-sans text-xs font-normal" style={{ color: 'var(--ink-secondary)' }}>
          {CEFR_DESCRIPTIONS[level]}
        </span>
      ) : null}
    </span>
  );
}
