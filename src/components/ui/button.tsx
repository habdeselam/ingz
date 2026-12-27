import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold cursor-pointer transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vermilion)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--accent)] text-[var(--on-accent)] border border-transparent shadow-[var(--button-shadow)] hover:bg-[var(--accent-hover)] hover:-translate-y-[1px]',
        vermilion:
          'bg-[var(--vermilion)] text-[var(--on-vermilion)] border border-transparent shadow-[var(--vermilion-shadow)] font-bold hover:bg-[var(--vermilion-hover)] hover:-translate-y-[1px]',
        dark: 'bg-[var(--obsidian-elevated)] text-[var(--obsidian-ink)] border border-[var(--obsidian-border)] hover:bg-[#242836] hover:-translate-y-[1px]',
        white:
          'bg-[#ffffff] text-[#090a0f] border border-white/80 hover:bg-[#f3f2ee] hover:-translate-y-[1px]',
        secondary:
          'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
        outline:
          'bg-transparent text-[var(--ink-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
        subtle:
          'bg-[var(--bg-inset)] text-[var(--ink-primary)] border border-transparent hover:bg-[var(--border-subtle)]',
        ghost:
          'bg-transparent text-[var(--ink-secondary)] border border-transparent hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]',
        destructive:
          'bg-[var(--status-danger)] text-white font-semibold border border-transparent hover:opacity-90',
      },
      size: {
        default: 'min-h-[44px] px-5 py-2.5',
        sm: 'min-h-[36px] px-4 py-1.5 text-xs',
        lg: 'min-h-[50px] px-7 py-3 text-[15px]',
        icon: 'min-h-[40px] min-w-[40px] h-[40px] w-[40px] p-0',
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
