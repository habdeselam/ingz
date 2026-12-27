import { useRef, useState } from 'react';
import { TRILINGUAL_TRAPS, type TrilingualTrap } from '../../data/trilingualTraps';
import {
  buildInterleavedBurst,
  computeAdaptiveTimerSec,
  computeLatencyStats,
} from '../../domain/thinkingMetrics';
import type { CefrLevel } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { ShadowPlayer } from '../audio/ShadowPlayer';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Input } from '../ui/input';

interface TrilingualBurstPanelProps {
  mode: 'burst' | 'taboo';
  learnerCefr: CefrLevel;
}

interface BurstRecord {
  trap: TrilingualTrap;
  response: string;
  onsetMs: number;
  triggeredCalque: boolean;
  hitTarget: boolean;
}

function NonVerbalCue({ trap }: { trap: TrilingualTrap }) {
  if (trap.visualType === 'spatial') {
    return (
      <div className="surface-inset p-4 flex flex-col items-center justify-center gap-2">
        {trap.spatialMode === 'over' ? (
          <svg viewBox="0 0 180 76" className="w-44 h-16" aria-hidden="true">
            <rect x="42" y="46" width="96" height="22" rx="6" fill="var(--border-strong)" />
            <path
              d="M28 40 Q 90 -4, 152 40"
              fill="none"
              stroke="var(--vermilion)"
              strokeWidth="3"
              strokeDasharray="6 4"
            />
            <circle cx="90" cy="18" r="8" fill="var(--vermilion)" />
          </svg>
        ) : trap.spatialMode === 'at' ? (
          <svg viewBox="0 0 180 76" className="w-44 h-16" aria-hidden="true">
            <line x1="60" y1="64" x2="60" y2="28" stroke="var(--vermilion)" strokeWidth="3" />
            <circle cx="60" cy="22" r="9" fill="var(--vermilion)" />
            <rect
              x="104"
              y="22"
              width="52"
              height="40"
              rx="10"
              fill="none"
              stroke="var(--ink-primary)"
              strokeWidth="2.5"
              strokeDasharray="5 4"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 180 76" className="w-44 h-16" aria-hidden="true">
            <rect x="34" y="20" width="46" height="36" rx="8" fill="var(--border-strong)" />
            <line
              x1="86"
              y1="38"
              x2="108"
              y2="38"
              stroke="var(--vermilion)"
              strokeWidth="2.5"
            />
            <circle cx="128" cy="38" r="14" fill="var(--vermilion)" />
          </svg>
        )}
        <span className="text-[11px] font-mono-metric text-[var(--ink-tertiary)]">
          Zero L1 translation — react directly from the cue
        </span>
      </div>
    );
  }

  if (trap.visualType === 'timeline') {
    return (
      <div className="surface-inset p-4 space-y-2.5">
        <div className="space-y-1">
          <div className="flex justify-between font-mono-metric text-[10px] text-[var(--ink-tertiary)]">
            <span>2021 (point)</span>
            <span>NOW</span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--ink-primary)]" />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between font-mono-metric text-[10px] text-[var(--ink-tertiary)]">
            <span>← 5 yrs duration →</span>
            <span>NOW</span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--vermilion)] w-3/4 ml-auto" />
        </div>
      </div>
    );
  }

  if (trap.visualType === 'taboo') {
    return (
      <div className="surface-inset p-4 space-y-2 text-center">
        <Badge variant="danger" className="font-mono-metric">
          BANNED: {(trap.bannedWords ?? []).join(' / ')}
        </Badge>
        <p className="text-xs font-medium text-[var(--ink-secondary)]">
          Circumlocute directly in English without using the banned cognate.
        </p>
      </div>
    );
  }

  return (
    <div className="surface-inset p-4 text-center">
      <p className="font-mono-metric text-sm font-semibold text-[var(--ink-primary)]">
        {trap.stemText}
      </p>
    </div>
  );
}

export function TrilingualBurstPanel({ mode, learnerCefr }: TrilingualBurstPanelProps) {
  const { runtime, profile } = useApp();
  const [burst, setBurst] = useState<TrilingualTrap[]>(() =>
    mode === 'taboo'
      ? TRILINGUAL_TRAPS.filter((t) => t.visualType === 'taboo')
      : buildInterleavedBurst(TRILINGUAL_TRAPS, 6, learnerCefr),
  );
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [records, setRecords] = useState<BurstRecord[]>([]);
  const [finished, setFinished] = useState(false);
  const shownAtRef = useRef<number>(performance.now());
  const firstKeyRef = useRef<number | null>(null);

  const activeTrap = burst[index] ?? null;

  const handleInputChange = (val: string) => {
    if (firstKeyRef.current === null && answer.length === 0 && val.length > 0) {
      firstKeyRef.current = Math.max(120, Math.round(performance.now() - shownAtRef.current));
    }
    setAnswer(val);
  };

  const handleNext = async () => {
    if (!activeTrap) return;
    const onsetMs =
      firstKeyRef.current ?? Math.max(250, Math.round(performance.now() - shownAtRef.current));
    const trimmed = answer.trim();
    const triggeredCalque = activeTrap.calqueRegex.test(trimmed);
    const bannedHit =
      mode === 'taboo' &&
      (activeTrap.bannedWords ?? []).some((w) => new RegExp(`\\b${w}\\b`, 'i').test(trimmed));
    const hitTarget = activeTrap.expectedRegex.test(trimmed) && !bannedHit;

    const nextRecords: BurstRecord[] = [
      ...records,
      {
        trap: activeTrap,
        response: trimmed,
        onsetMs,
        triggeredCalque: triggeredCalque || bannedHit,
        hitTarget,
      },
    ];
    setRecords(nextRecords);
    setAnswer('');
    firstKeyRef.current = null;
    shownAtRef.current = performance.now();

    if (index + 1 >= burst.length) {
      setFinished(true);
      if (profile) {
        const triggered = nextRecords.filter((r) => r.triggeredCalque);
        if (triggered.length > 0) {
          await runtime.adaptive.recordMistakes(
            profile.id,
            'thinking',
            triggered.map((r) => ({
              patternCode: `trap_${r.trap.id.replace('-', '_')}`,
              skill: 'thinking',
              category: r.trap.sourceEngine,
              label: r.trap.title,
              l1Transfer: r.trap.l1Transfer,
              badExample: r.response || r.trap.errorExample,
              goodExample: r.trap.targetExample,
              explanation: r.trap.contrastiveTip,
            })),
          );
        }
      }
      return;
    }

    setIndex((prev) => prev + 1);
  };

  const resetBurst = () => {
    setBurst(
      mode === 'taboo'
        ? TRILINGUAL_TRAPS.filter((t) => t.visualType === 'taboo')
        : buildInterleavedBurst(TRILINGUAL_TRAPS, 6, learnerCefr),
    );
    setIndex(0);
    setAnswer('');
    setRecords([]);
    setFinished(false);
    firstKeyRef.current = null;
    shownAtRef.current = performance.now();
  };

  if (finished) {
    const stats = computeLatencyStats(records.map((r) => r.onsetMs));
    const accuracy =
      records.length > 0 ? records.filter((r) => r.hitTarget).length / records.length : 0;
    const nextTimerSec = computeAdaptiveTimerSec(stats.p75Ms, accuracy);
    const microRepairs = records.filter((r) => r.triggeredCalque || !r.hitTarget).slice(0, 2);

    return (
      <Card>
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-semibold">Post-burst reflex summary</h2>
            <Button variant="secondary" size="sm" onClick={resetBurst}>
              Run new burst
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-metric">
            <div className="surface-inset p-3.5 space-y-0.5">
              <p className="text-[10px] text-[var(--ink-tertiary)]">Latency CV</p>
              <p className="text-lg font-semibold">{stats.cv.toFixed(2)}</p>
            </div>
            <div className="surface-inset p-3.5 space-y-0.5">
              <p className="text-[10px] text-[var(--ink-tertiary)]">Access band</p>
              <p className="text-xs font-semibold capitalize">
                {stats.accessBand.replace('_', ' ')}
              </p>
            </div>
            <div className="surface-inset p-3.5 space-y-0.5">
              <p className="text-[10px] text-[var(--ink-tertiary)]">Accuracy</p>
              <p className="text-lg font-semibold">{Math.round(accuracy * 100)}%</p>
            </div>
            <div className="surface-inset p-3.5 space-y-0.5">
              <p className="text-[10px] text-[var(--ink-tertiary)]">Next p75 timer</p>
              <p className="text-lg font-semibold">{nextTimerSec}s</p>
            </div>
          </div>

          {microRepairs.length > 0 ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[var(--ink-secondary)]">
                1-Tap contrastive micro-repair (post-burst only)
              </p>
              {microRepairs.map((item) => (
                <div
                  key={item.trap.id}
                  className="rounded-[16px] border border-[var(--vermilion-border)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold">{item.trap.title}</span>
                    <Badge variant="outline" className="font-mono-metric text-[10px]">
                      {item.trap.badge}
                    </Badge>
                  </div>
                  <p className="text-xs font-medium text-[var(--ink-secondary)]">
                    Target: <strong className="text-[var(--ink-primary)]">{item.trap.targetExample}</strong>{' '}
                    — {item.trap.contrastiveTip}
                  </p>
                  <ShadowPlayer text={item.trap.targetExample} synthesis={null} />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs font-semibold text-[var(--on-positive-soft)]">
              Clean burst — zero calques triggered.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  if (!activeTrap) return null;

  return (
    <Card>
      <CardContent className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="vermilion" className="font-mono-metric">
              {activeTrap.badge}
            </Badge>
            <span className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
              Item {index + 1} / {burst.length}
            </span>
          </div>
          <span className="font-mono-metric text-[11px] text-[var(--ink-tertiary)]">
            Uncued production · Zero MCQ
          </span>
        </div>

        <NonVerbalCue trap={activeTrap} />

        <p className="font-display text-xl font-semibold leading-snug text-[var(--ink-primary)]">
          {activeTrap.conceptPrompt}
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            aria-label="Uncued English response"
            placeholder="Respond directly in English..."
            value={answer}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && answer.trim().length > 0) {
                e.preventDefault();
                void handleNext();
              }
            }}
          />
          <Button
            variant="vermilion"
            onClick={() => void handleNext()}
            disabled={answer.trim().length === 0}
            className="shrink-0"
          >
            {index + 1 >= burst.length ? 'Finish burst' : 'Next cue'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
