import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface FluencyArcGaugeProps {
  value: number;
  max?: number;
  label?: string;
  size?: number;
  accentColor?: string;
  trackColor?: string;
  className?: string;
}

/**
 * Preply-inspired 180-degree semi-circular fluency score gauge.
 */
export function FluencyArcGauge({
  value,
  max = 100,
  label = 'Fluency',
  size = 188,
  accentColor = 'var(--accent)',
  trackColor = 'var(--bg-inset)',
  className,
}: FluencyArcGaugeProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(safeMax, value));
  const pct = clamped / safeMax;

  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  const d = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;

  return (
    <div
      className={cn('relative inline-flex flex-col items-center justify-end', className)}
      style={{ width: size }}
    >
      <svg
        width={size}
        height={size / 2 + 16}
        viewBox={`0 0 ${size} ${size / 2 + 16}`}
        className="overflow-visible"
        aria-hidden="true"
      >
        <path
          d={d}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <path
          d={d}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.2, 0, 0, 1)' }}
        />
      </svg>
      <div className="absolute bottom-1 inset-x-0 flex flex-col items-center leading-none">
        <span className="text-[2.1rem] font-extrabold tracking-[-0.04em] text-[var(--ink-primary)] tabular-nums">
          {Math.round(clamped)}
        </span>
        <span className="text-[11px] font-semibold text-[var(--ink-tertiary)] mt-1">{label}</span>
      </div>
    </div>
  );
}

interface SkillProgressRingProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
  className?: string;
}

/**
 * Clean circular progress ring wrapping a CEFR tier or numeric metric.
 */
export function SkillProgressRing({
  value,
  max = 100,
  size = 64,
  strokeWidth = 6,
  color = 'var(--accent)',
  trackColor = 'var(--bg-inset)',
  children,
  className,
}: SkillProgressRingProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(safeMax, value));
  const pct = clamped / safeMax;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  return (
    <div
      className={cn('relative inline-flex items-center justify-center shrink-0', className)}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 400ms cubic-bezier(0.2, 0, 0, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}
