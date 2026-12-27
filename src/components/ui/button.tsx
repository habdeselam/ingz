import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] text-sm font-medium cursor-pointer transition-[background-color,border-color,color,box-shadow,transform] duration-100 ease-out active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--accent)] text-[var(--on-accent)] font-semibold border border-transparent shadow-[var(--button-shadow)] hover:bg-[var(--accent-hover)]',
        secondary:
          'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-[0_1px_1px_rgba(15,23,42,0.03)] hover:bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
        outline:
          'bg-transparent text-[var(--ink-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
        subtle:
          'bg-[var(--bg-inset)] text-[var(--ink-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
        ghost:
          'bg-transparent text-[var(--ink-secondary)] border border-transparent hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]',
        destructive:
          'bg-[var(--status-danger)] text-white dark:text-[#230604] font-semibold border border-transparent shadow-sm hover:opacity-90',
      },
      size: {
        default: 'min-h-[44px] px-4 py-2',
        sm: 'min-h-[38px] px-3 py-1.5 text-xs',
        lg: 'min-h-[48px] px-5 py-2.5 text-[15px]',
        icon: 'min-h-[44px] min-w-[44px] h-11 w-11 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

// eslint-disable-next-line react-refresh/only-export-components
export { Button, buttonVariants };
