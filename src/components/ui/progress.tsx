import * as ProgressPrimitive from '@radix-ui/react-progress';
import * as React from 'react';
import { cn } from '../../lib/utils';

interface ProgressProps extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  indicatorColor?: string;
}

const Progress = React.forwardRef<React.ComponentRef<typeof ProgressPrimitive.Root>, ProgressProps>(
  ({ className, value = 0, max = 100, indicatorColor, ...props }, ref) => {
    const safeMax = max > 0 ? max : 100;
    const safeValue = Math.max(0, Math.min(safeMax, value ?? 0));
    const pct = (safeValue / safeMax) * 100;

    return (
      <ProgressPrimitive.Root
        ref={ref}
        value={safeValue}
        max={safeMax}
        className={cn(
          'relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]',
          className,
        )}
        {...props}
      >
        <ProgressPrimitive.Indicator
          className="h-full w-full flex-1 rounded-full transition-transform duration-300 ease-out"
          style={{
            transform: `translateX(-${100 - pct}%)`,
            backgroundColor: indicatorColor ?? 'var(--accent)',
          }}
        />
      </ProgressPrimitive.Root>
    );
  },
);
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
