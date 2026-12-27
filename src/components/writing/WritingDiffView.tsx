import { useMemo, useState } from 'react';
import { computeWordDiff, summarizeDiffStats } from '../../domain/diff';
import type { L1Transfer, WritingChangeExplanation } from '../../domain/types';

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
        <span style={{ color: 'var(--ink-secondary)' }}>Inline word diff</span>
        <div className="flex items-center gap-3">
          <span style={{ color: 'var(--status-danger)' }}>-{stats.removed} removed</span>
          <span style={{ color: 'var(--status-positive)' }}>+{stats.added} added</span>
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
                className="mr-1 px-1 py-0.5 rounded line-through"
                style={{
                  backgroundColor: 'var(--status-danger-bg)',
                  color: 'var(--status-danger)',
                }}
              >
                {token.value}
              </del>
            );
          }
          if (token.type === 'added') {
            return (
              <ins
                key={`ad-${idx}`}
                className="mr-1 px-1 py-0.5 rounded underline decoration-1 underline-offset-2"
                style={{
                  backgroundColor: 'var(--status-positive-bg)',
                  color: 'var(--status-positive)',
                }}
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
          <p className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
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
                  className="min-h-[36px] px-3 rounded-full text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? item.l1Transfer !== 'none'
                        ? 'var(--status-danger-bg)'
                        : 'var(--accent-soft)'
                      : 'var(--bg-inset)',
                    color: active
                      ? item.l1Transfer !== 'none'
                        ? 'var(--status-danger)'
                        : 'var(--accent)'
                      : 'var(--ink-secondary)',
                    border: `1px solid ${active ? 'currentColor' : 'var(--border-hairline)'}`,
                  }}
                >
                  {L1_LABEL[item.l1Transfer]}: {item.original}
                </button>
              );
            })}
          </div>

          {activeExplanation ? (
            <div className="surface-inset p-3.5 text-sm space-y-1">
              <p className="font-mono-metric text-xs">
                <span style={{ color: 'var(--status-danger)' }}>{activeExplanation.original}</span>{' '}
                →{' '}
                <span style={{ color: 'var(--status-positive)' }}>{activeExplanation.revised}</span>
              </p>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                {activeExplanation.why}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
