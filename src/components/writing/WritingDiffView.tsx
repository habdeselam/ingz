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
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-metric">
        <span className="text-[var(--ink-secondary)]">Inline word diff</span>
        <div className="flex items-center gap-3">
          <span className="text-[var(--status-danger)]">-{stats.removed} removed</span>
          <span className="text-[var(--status-positive)]">+{stats.added} added</span>
        </div>
      </div>

      <div
        className="surface-inset p-4 text-sm leading-7"
        aria-label="Comparison between your draft and the rewritten version"
      >
        {tokens.map((token, idx) => {
          if (token.type === 'removed') {
            return (
              <del
                key={`rm-${idx}`}
                className="mr-1 px-1 py-0.5 rounded-[4px] line-through bg-[var(--status-danger-bg)] text-[var(--status-danger)]"
              >
                {token.value}
              </del>
            );
          }
          if (token.type === 'added') {
            return (
              <ins
                key={`ad-${idx}`}
                className="mr-1 px-1 py-0.5 rounded-[4px] underline decoration-1 underline-offset-2 bg-[var(--status-positive-bg)] text-[var(--status-positive)]"
              >
                {token.value}
              </ins>
            );
          }
          return (
            <span key={`eq-${idx}`} className="mr-1">
              {token.value}
            </span>
          );
        })}
      </div>

      {explanations.length > 0 ? (
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">
            Why it changed (select a note)
          </p>
          <div className="flex flex-wrap gap-2">
            {explanations.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={`${item.original}-${idx}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedIndex(idx)}
                  className={cn(
                    'min-h-[36px] px-3 rounded-full text-xs font-medium cursor-pointer border transition-colors',
                    active
                      ? item.l1Transfer !== 'none'
                        ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger-border)]'
                        : 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                      : 'bg-[var(--bg-inset)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]',
                  )}
                >
                  {L1_LABEL[item.l1Transfer]}: {item.original}
                </button>
              );
            })}
          </div>

          {activeExplanation ? (
            <div className="surface-inset p-3.5 text-sm space-y-1">
              <p className="font-mono-metric text-xs">
                <span className="text-[var(--status-danger)]">{activeExplanation.original}</span> →{' '}
                <span className="text-[var(--status-positive)]">{activeExplanation.revised}</span>
              </p>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                {activeExplanation.why}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
