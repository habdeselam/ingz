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
        'inline-flex items-center gap-1.5 rounded-full font-mono-metric font-semibold leading-none bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f] border border-transparent',
        sizeClass,
        className,
      )}
    >
      <span>{level}</span>
      {showDescription ? (
        <span className="font-sans text-xs font-medium opacity-80">{CEFR_DESCRIPTIONS[level]}</span>
      ) : null}
    </span>
  );
}
