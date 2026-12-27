import { CEFR_DESCRIPTIONS } from '../../domain/cefr';
import type { CefrLevel } from '../../domain/types';
import { cn } from '../../lib/utils';

interface CefrBadgeProps {
  level: CefrLevel;
  showDescription?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function CefrBadge({
  level,
  showDescription = false,
  size = 'md',
  className,
}: CefrBadgeProps) {
  const sizeClass =
    size === 'lg'
      ? 'px-3.5 py-1.5 text-sm'
      : size === 'sm'
        ? 'px-2.5 py-1 text-[11px]'
        : 'px-3 py-1 text-xs';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-mono-metric font-bold leading-none bg-[var(--accent-soft)] text-[var(--on-accent-soft)] border border-[var(--accent-border)]',
        sizeClass,
        className,
      )}
    >
      <span>{level}</span>
      {showDescription ? (
        <span className="font-sans text-xs font-medium text-[var(--ink-secondary)]">
          {CEFR_DESCRIPTIONS[level]}
        </span>
      ) : null}
    </span>
  );
}
