import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-[var(--bg-inset)] text-[var(--ink-primary)] border-transparent',
        accent:
          'bg-[var(--accent-soft)] text-[var(--on-accent-soft)] border-[var(--accent-border)]',
        solidAccent: 'bg-[var(--accent)] text-[var(--on-accent)] border-transparent font-bold',
        vermilion:
          'bg-[var(--vermilion-soft)] text-[var(--on-vermilion-soft)] border-[var(--vermilion-border)]',
        solidVermilion:
          'bg-[var(--vermilion)] text-[var(--on-vermilion)] border-transparent font-bold',
        obsidian:
          'bg-[var(--obsidian-card)] text-[var(--obsidian-ink)] border-[var(--obsidian-border)]',
        secondary:
          'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-hairline)]',
        outline: 'bg-transparent text-[var(--ink-secondary)] border-[var(--border-hairline)]',
        positive:
          'bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] border-[var(--status-positive-border)]',
        warning:
          'bg-[var(--status-warning-bg)] text-[var(--on-warning-soft)] border-[var(--status-warning-border)]',
        danger:
          'bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)] border-[var(--status-danger-border)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants };
