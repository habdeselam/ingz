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
      ? 'px-3 py-1 text-base'
      : size === 'sm'
        ? 'px-2 py-0.5 text-[11px]'
        : 'px-2.5 py-1 text-sm';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-mono-metric font-semibold leading-none border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--on-accent-soft)]',
        sizeClass,
        className,
      )}
    >
      <span>{level}</span>
      {showDescription ? (
        <span className="font-sans text-xs font-normal text-[var(--ink-secondary)]">
          {CEFR_DESCRIPTIONS[level]}
        </span>
      ) : null}
    </span>
  );
}
