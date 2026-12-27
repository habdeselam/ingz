import * as React from 'react';
import { cn } from '../../lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] transition-[border-color,background-color,box-shadow] duration-150 focus-visible:bg-[var(--bg-surface)] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-accent)] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export { Input };
