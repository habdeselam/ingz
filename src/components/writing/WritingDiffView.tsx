import { useMemo, useState } from 'react';
import { computeWordDiff, summarizeDiffStats } from '../../domain/diff';
import type { L1Transfer, WritingChangeExplanation } from '../../domain/types';
import { cn } from '../../lib/utils';

interface WritingDiffViewProps {
  original: string;
  revised: string;
  explanations: WritingChangeExplanation[];
}

const L1_LABEL: Record<L1Transfer, string> = {
  none: 'Style / clarity',
  french: 'French transfer',
  arabic: 'Arabic transfer',
  darja: 'Darja transfer',
};

export function WritingDiffView({ original, revised, explanations }: WritingDiffViewProps) {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const tokens = useMemo(() => computeWordDiff(original, revised), [original, revised]);
  const stats = useMemo(() => summarizeDiffStats(tokens), [tokens]);
  const activeExplanation = explanations[selectedIndex] ?? explanations[0] ?? null;

  return (
    <div className="space-y-3.5">
      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-metric">
          <span className="font-sans text-xs font-medium text-[var(--ink-secondary)]">
            Inline word diff
          </span>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-[var(--on-danger-soft)]">-{stats.removed} removed</span>
            <span className="text-[var(--on-positive-soft)]">+{stats.added} added</span>
          </div>
        </div>

        <div
          className="flex flex-wrap items-baseline gap-x-1 gap-y-1 text-sm leading-6 text-[var(--ink-primary)]"
          aria-label="Comparison between your draft and the rewritten version"
        >
          {tokens.map((token, idx) => {
            if (token.type === 'removed') {
              return (
                <del
                  key={`rm-${idx}`}
                  className="px-1 py-0.5 rounded-[4px] line-through bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)] break-words"
                >
                  {token.value}
                </del>
              );
            }
            if (token.type === 'added') {
              return (
                <ins
                  key={`ad-${idx}`}
                  className="px-1 py-0.5 rounded-[4px] underline decoration-1 underline-offset-2 bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] break-words"
                >
                  {token.value}
                </ins>
              );
            }
            return (
              <span key={`eq-${idx}`} className="break-words">
                {token.value}
              </span>
            );
          })}
        </div>
      </div>

      {explanations.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {explanations.map((item, idx) => {
              const active = idx === selectedIndex;
              const isTransfer = item.l1Transfer !== 'none';
              return (
                <button
                  key={`${item.original}-${idx}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedIndex(idx)}
                  className={cn(
                    'min-h-[34px] px-3 rounded-full text-xs font-medium cursor-pointer border transition-colors duration-100',
                    active
                      ? isTransfer
                        ? 'bg-[var(--status-warning-bg)] text-[var(--on-warning-soft)] border-[var(--status-warning-border)]'
                        : 'bg-[var(--accent-soft)] text-[var(--on-accent-soft)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]',
                  )}
                >
                  {L1_LABEL[item.l1Transfer]}: {item.original}
                </button>
              );
            })}
          </div>

          {activeExplanation ? (
            <div
              className={cn(
                'rounded-[10px] border p-3.5 text-sm space-y-1.5',
                activeExplanation.l1Transfer !== 'none'
                  ? 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]',
              )}
            >
              <p className="font-mono-metric text-xs font-medium">
                <span className="text-[var(--on-danger-soft)]">{activeExplanation.original}</span>{' '}
                <span className="text-[var(--ink-tertiary)]">→</span>{' '}
                <span className="text-[var(--on-positive-soft)]">{activeExplanation.revised}</span>
              </p>
              <p className="text-xs leading-relaxed text-[var(--ink-primary)]/90">
                {activeExplanation.why}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
