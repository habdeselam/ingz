import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold cursor-pointer transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--accent)] text-[var(--on-accent)] border border-transparent shadow-[var(--button-shadow)] hover:bg-[var(--accent-hover)] hover:-translate-y-[1px]',
        dark: 'bg-[var(--nav-active-bg)] text-[var(--nav-active-ink)] border border-transparent shadow-sm hover:opacity-92 hover:-translate-y-[1px]',
        white:
          'bg-white text-[#0b132b] border border-white/80 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.22)] hover:bg-[#f8fafc] hover:-translate-y-[1px]',
        secondary:
          'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-[0_2px_6px_rgba(15,23,42,0.04)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
        outline:
          'bg-transparent text-[var(--ink-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
        subtle:
          'bg-[var(--bg-inset)] text-[var(--ink-primary)] border border-transparent hover:bg-[var(--border-subtle)]',
        ghost:
          'bg-transparent text-[var(--ink-secondary)] border border-transparent hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]',
        destructive:
          'bg-[var(--status-danger)] text-white font-semibold border border-transparent shadow-[0_8px_20px_-6px_rgba(220,38,38,0.45)] hover:opacity-90',
      },
      size: {
        default: 'min-h-[46px] px-5 py-2.5',
        sm: 'min-h-[38px] px-4 py-1.5 text-xs',
        lg: 'min-h-[52px] px-7 py-3 text-[15px]',
        icon: 'min-h-[42px] min-w-[42px] h-[42px] w-[42px] p-0',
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
