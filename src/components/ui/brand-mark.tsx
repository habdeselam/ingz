import { cn } from '../../lib/utils';

interface BrandMarkProps {
  className?: string;
  size?: 'sm' | 'md';
  variant?: 'dot' | 'emblem';
}

/**
 * Cadence v5 mark: minimal Signal Vermilion acoustic dot (default)
 * or Pitch Obsidian circular emblem with Vermilion pulse bar.
 */
export function BrandMark({ className, size = 'md', variant = 'dot' }: BrandMarkProps) {
  if (variant === 'dot') {
    const dotSize = size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5';
    return (
      <span
        className={cn(
          'inline-block shrink-0 rounded-full bg-[var(--vermilion)]',
          dotSize,
          className,
        )}
        aria-hidden="true"
      />
    );
  }

  const dims = size === 'sm' ? 'h-8 w-8 rounded-full' : 'h-9 w-9 rounded-full';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border border-[var(--obsidian-border)]',
        dims,
        className,
      )}
      aria-hidden="true"
    >
      <svg
        width={size === 'sm' ? 16 : 18}
        height={size === 'sm' ? 16 : 18}
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="2.8" y="8" width="2.4" height="6" rx="1.2" fill="currentColor" opacity="0.7" />
        <rect x="6.9" y="4" width="2.4" height="12" rx="1.2" fill="var(--vermilion)" />
        <rect x="11" y="6" width="2.4" height="9" rx="1.2" fill="currentColor" />
        <rect
          x="15.1"
          y="8.5"
          width="2.4"
          height="4.5"
          rx="1.2"
          fill="currentColor"
          opacity="0.6"
        />
      </svg>
    </span>
  );
}
