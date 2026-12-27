import * as React from 'react';
import { cn } from '../../lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex min-h-[46px] w-full rounded-[var(--radius-control)] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--border-strong)] focus-visible:bg-[var(--bg-surface)] focus-visible:border-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--ring-accent)] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export { Input };
