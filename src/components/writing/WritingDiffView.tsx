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
    <div className="space-y-4">
      <div className="rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--ink-secondary)]">Inline word diff</span>
          <div className="flex items-center gap-3 font-mono-metric text-[11px] font-semibold">
            <span className="text-[var(--on-danger-soft)]">-{stats.removed} removed</span>
            <span className="text-[var(--on-positive-soft)]">+{stats.added} added</span>
          </div>
        </div>

        <div
          className="flex flex-wrap items-baseline gap-x-1 gap-y-1.5 text-sm leading-6 text-[var(--ink-primary)]"
          aria-label="Comparison between your draft and the rewritten version"
        >
          {tokens.map((token, idx) => {
            if (token.type === 'removed') {
              return (
                <del
                  key={`rm-${idx}`}
                  className="px-1.5 py-0.5 rounded-md line-through bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)] break-words"
                >
                  {token.value}
                </del>
              );
            }
            if (token.type === 'added') {
              return (
                <ins
                  key={`ad-${idx}`}
                  className="px-1.5 py-0.5 rounded-md font-semibold no-underline bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] break-words"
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
        <div className="space-y-3">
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
                    'min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer border transition-colors',
                    active
                      ? isTransfer
                        ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border-[var(--obsidian-canvas)] dark:bg-[#f7f7f5] dark:text-[#090a0f] dark:border-[#f7f7f5]'
                        : 'bg-[var(--bg-inset)] text-[var(--ink-primary)] border-[var(--ink-primary)]'
                      : isTransfer
                        ? 'bg-[var(--vermilion-soft)] text-[var(--on-vermilion-soft)] border-[var(--vermilion-border)] hover:border-[var(--vermilion)]'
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
                'rounded-[16px] border p-4 text-sm space-y-1.5',
                activeExplanation.l1Transfer !== 'none'
                  ? 'border-[var(--vermilion-border)] bg-[var(--bg-surface)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-inset)]',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-metric text-[11px] font-semibold text-[var(--on-vermilion-soft)]">
                  {L1_LABEL[activeExplanation.l1Transfer]}
                </span>
                <p className="font-mono-metric text-xs font-semibold">
                  <del className="text-[var(--on-danger-soft)] mr-1">
                    {activeExplanation.original}
                  </del>
                  <span className="text-[var(--ink-tertiary)] mr-1">→</span>
                  <ins className="text-[var(--on-positive-soft)] no-underline">
                    {activeExplanation.revised}
                  </ins>
                </p>
              </div>
              <p className="text-xs font-medium leading-relaxed text-[var(--ink-secondary)]">
                {activeExplanation.why}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
