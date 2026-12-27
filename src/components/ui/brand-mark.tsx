import { cn } from '../../lib/utils';

interface BrandMarkProps {
  className?: string;
  size?: 'sm' | 'md';
}

/**
 * Minimal acoustic-cadence emblem representing four balanced output pillars.
 */
export function BrandMark({ className, size = 'md' }: BrandMarkProps) {
  const dims = size === 'sm' ? 'h-7 w-7 rounded-[7px]' : 'h-8 w-8 rounded-[9px]';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--button-shadow)]',
        dims,
        className,
      )}
      aria-hidden="true"
    >
      <svg
        width={size === 'sm' ? 15 : 17}
        height={size === 'sm' ? 15 : 17}
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="3" y="8" width="2.5" height="6" rx="1.25" fill="currentColor" />
        <rect x="7.25" y="4" width="2.5" height="12" rx="1.25" fill="currentColor" />
        <rect x="11.5" y="6.5" width="2.5" height="9" rx="1.25" fill="currentColor" />
        <rect x="15.75" y="9" width="2.5" height="4" rx="1.25" fill="currentColor" opacity="0.72" />
      </svg>
    </span>
  );
}
