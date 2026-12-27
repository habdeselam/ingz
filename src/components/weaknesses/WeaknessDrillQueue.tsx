import { CheckCircle2, Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { L1Transfer, MasteryStatus, MistakePattern } from '../../domain/types';
import { cn } from '../../lib/utils';
import {
  computeHlrRecall,
  RESOLVED_STREAK_THRESHOLD,
} from '../../services/adaptiveEngineService';
import { useApp } from '../../state/AppContext';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Progress } from '../ui/progress';

const STATUS_STYLE: Record<
  MasteryStatus,
  { label: string; variant: 'danger' | 'warning' | 'positive'; barColor: string }
> = {
  active: { label: 'Active', variant: 'danger', barColor: 'var(--vermilion)' },
  improving: { label: 'Improving', variant: 'warning', barColor: 'var(--status-warning)' },
  resolved: { label: 'Resolved', variant: 'positive', barColor: 'var(--status-positive)' },
};

export function WeaknessDrillQueue() {
  const { runtime, profile, navigate } = useApp();
  const [statusFilter, setStatusFilter] = useState<'all' | MasteryStatus>('all');
  const [l1Filter, setL1Filter] = useState<'all' | L1Transfer>('all');
  const [allPatterns, setAllPatterns] = useState<MistakePattern[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!profile) {
        setAllPatterns([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const rows = await runtime.adaptive.getWeaknessQueue(profile.id, true);
        if (active) setAllPatterns(rows);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load weakness queue.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profile, runtime, tick]);

  const activeCount = allPatterns.filter((p) => p.masteryStatus === 'active').length;
  const improvingCount = allPatterns.filter((p) => p.masteryStatus === 'improving').length;
  const resolvedCount = allPatterns.filter((p) => p.masteryStatus === 'resolved').length;

  const filtered = allPatterns.filter((item) => {
    if (statusFilter !== 'all' && item.masteryStatus !== statusFilter) return false;
    if (l1Filter !== 'all' && item.l1Transfer !== l1Filter) return false;
    return true;
  });

  const handleMarkClean = async (pattern: MistakePattern) => {
    if (!profile) return;
    setErrorMsg(null);
    try {
      await runtime.adaptive.recordCleanAttempt(profile.id, pattern.skill, [pattern.patternCode]);
      setTick((prev) => prev + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record clean drill.');
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
          Mistake memory · FR / AR / DZ transfers
        </p>
        <h1 className="font-display text-[2.15rem] sm:text-[2.6rem] font-semibold tracking-[-0.032em] leading-[1.06]">
          Drill my weaknesses
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[62ch]">
          Recurring patterns surface inside daily prompts. Hit 2 clean attempts for improving, and 4
          to resolve.
        </p>
      </header>

      {/* 3-Tile Summary KPI Strip */}
      <section aria-label="Pattern mastery summary" className="grid gap-3.5 sm:grid-cols-3">
        <div className="rounded-[20px] bg-[var(--bg-featured)] border border-[var(--border-featured)] p-5 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">Active patterns</p>
            <p className="text-[11px] text-[var(--ink-tertiary)]">Surfaced first in daily drills</p>
          </div>
          <span className="font-mono-metric text-3xl font-semibold text-[var(--on-vermilion-soft)]">
            {activeCount}
          </span>
        </div>

        <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-5 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">Improving</p>
            <p className="text-[11px] text-[var(--ink-tertiary)]">2–3 clean attempts logged</p>
          </div>
          <span className="font-mono-metric text-3xl font-semibold text-[var(--on-warning-soft)]">
            {improvingCount}
          </span>
        </div>

        <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] p-5 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">Resolved</p>
            <p className="text-[11px] text-[var(--ink-tertiary)]">4+ clean attempts mastered</p>
          </div>
          <span className="font-mono-metric text-3xl font-semibold text-[var(--on-positive-soft)]">
            {resolvedCount}
          </span>
        </div>
      </section>

      {errorMsg ? (
        <p
          role="alert"
          className="text-sm font-medium px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
        >
          {errorMsg}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Filter by mastery status"
          className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
        >
          {(['all', 'active', 'improving', 'resolved'] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={cn(
                'min-h-[34px] px-3.5 rounded-full text-xs font-semibold capitalize cursor-pointer transition-colors whitespace-nowrap',
                statusFilter === status
                  ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f6f7fa] dark:text-[#151a25]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
              )}
            >
              {status}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Filter by transfer origin"
          className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
        >
          {(
            [
              { id: 'all', label: 'All origins' },
              { id: 'french', label: 'French' },
              { id: 'arabic', label: 'Arabic' },
              { id: 'darja', label: 'Darja' },
              { id: 'none', label: 'General' },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={l1Filter === option.id}
              onClick={() => setL1Filter(option.id)}
              className={cn(
                'min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap',
                l1Filter === option.id
                  ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f6f7fa] dark:text-[#151a25]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Card>
          <CardContent className="p-6 text-sm font-medium text-[var(--ink-secondary)]">
            Loading recurring patterns...
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--vermilion-soft)] text-[var(--on-vermilion-soft)]">
                <Target size={20} strokeWidth={2} aria-hidden="true" />
              </span>
              <h2 className="font-display text-xl font-semibold">No patterns queued yet</h2>
            </div>
            <p className="text-sm text-[var(--ink-secondary)] max-w-[50ch]">
              Run a Writing or Speaking session to automatically capture recurring mistakes and L1
              transfers.
            </p>
            <Button
              variant="vermilion"
              onClick={() => {
                navigate('practice', { practiceTab: 'writing' });
              }}
            >
              Open Writing studio
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const status = STATUS_STYLE[item.masteryStatus];
            return (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardContent className="p-6 flex flex-col justify-between h-full gap-4">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-[1.25rem] font-semibold tracking-[-0.02em] leading-snug">
                          {item.label}
                        </h2>
                        <p className="text-xs font-mono-metric font-medium text-[var(--ink-tertiary)] mt-1">
                          {SKILL_LABELS[item.skill]} · Seen {item.occurrences}x
                          {item.l1Transfer !== 'none' ? ` · ${item.l1Transfer} transfer` : ''} ·
                          Stage {Math.min(3, item.probeStage ?? 0)}/3 · Recall{' '}
                          {Math.round(
                            computeHlrRecall(
                              Math.max(
                                0,
                                (Date.now() - Date.parse(item.lastCleanAt ?? item.lastSeenAt)) /
                                  86_400_000,
                              ),
                              item.halfLifeDays ?? 1,
                            ) * 100,
                          )}
                          %
                        </p>
                      </div>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                      <div className="p-3.5 rounded-[14px] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]">
                        <p className="font-semibold mb-1">Avoid</p>
                        <p className="font-mono-metric font-semibold break-words">
                          {item.badExample}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-[14px] border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)]">
                        <p className="font-semibold mb-1">Natural</p>
                        <p className="font-mono-metric font-semibold break-words">
                          {item.goodExample}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs font-medium leading-relaxed text-[var(--ink-secondary)]">
                      {item.explanation}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex-1 min-w-[140px] space-y-2">
                      <div className="flex justify-between text-xs font-mono-metric font-semibold">
                        <span className="text-[var(--ink-secondary)]">Clean streak</span>
                        <span>
                          {item.cleanStreak}/{RESOLVED_STREAK_THRESHOLD}
                        </span>
                      </div>
                      <Progress
                        value={item.cleanStreak}
                        max={RESOLVED_STREAK_THRESHOLD}
                        indicatorColor={status.barColor}
                        aria-label={`${item.label} clean streak`}
                      />
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleMarkClean(item)}
                    >
                      <CheckCircle2 size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Log clean drill</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
