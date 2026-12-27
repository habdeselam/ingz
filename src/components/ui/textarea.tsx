import * as React from 'react';
import { cn } from '../../lib/utils';

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex w-full rounded-[var(--radius-control)] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 text-sm leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--border-strong)] focus-visible:bg-[var(--bg-surface)] focus-visible:border-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--ring-accent)] disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export { Textarea };
