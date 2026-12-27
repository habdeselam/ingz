import { cn } from '../../lib/utils';

interface BrandMarkProps {
  className?: string;
  size?: 'sm' | 'md';
}

/**
 * Dynamic Cobalt circular emblem representing four balanced speaking/output waves.
 */
export function BrandMark({ className, size = 'md' }: BrandMarkProps) {
  const dims = size === 'sm' ? 'h-8 w-8 rounded-full' : 'h-9 w-9 rounded-full';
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
        width={size === 'sm' ? 16 : 18}
        height={size === 'sm' ? 16 : 18}
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="2.8" y="8" width="2.6" height="6" rx="1.3" fill="currentColor" opacity="0.85" />
        <rect x="7" y="4" width="2.6" height="12" rx="1.3" fill="currentColor" />
        <rect x="11.2" y="6" width="2.6" height="9" rx="1.3" fill="currentColor" />
        <rect
          x="15.4"
          y="8.5"
          width="2.6"
          height="4.5"
          rx="1.3"
          fill="currentColor"
          opacity="0.7"
        />
      </svg>
    </span>
  );
}
