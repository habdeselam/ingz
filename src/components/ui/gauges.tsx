import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface FluencyArcGaugeProps {
  value: number;
  max?: number;
  label?: string;
  size?: number;
  accentColor?: string;
  trackColor?: string;
  valueColor?: string;
  labelColor?: string;
  showPercent?: boolean;
  className?: string;
}

/**
 * 180-degree semi-circular fluency score gauge tuned for Pitch Obsidian or Gallery Chalk surfaces.
 */
export function FluencyArcGauge({
  value,
  max = 100,
  label = 'Output ratio',
  size = 180,
  accentColor = 'var(--vermilion)',
  trackColor = 'var(--bg-inset)',
  valueColor = 'var(--ink-primary)',
  labelColor = 'var(--ink-tertiary)',
  showPercent = false,
  className,
}: FluencyArcGaugeProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(safeMax, value));
  const pct = clamped / safeMax;

  const strokeWidth = 12;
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
        height={size / 2 + 14}
        viewBox={`0 0 ${size} ${size / 2 + 14}`}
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
        <span
          className="font-mono-metric text-[2rem] font-semibold tracking-[-0.04em] tabular-nums"
          style={{ color: valueColor }}
        >
          {Math.round(clamped)}
          {showPercent ? '%' : ''}
        </span>
        <span className="text-[11px] font-medium mt-1" style={{ color: labelColor }}>
          {label}
        </span>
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
  color = 'var(--vermilion)',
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
