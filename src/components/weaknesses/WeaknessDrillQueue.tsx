import { CheckCircle2, Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { L1Transfer, MasteryStatus, MistakePattern } from '../../domain/types';
import { RESOLVED_STREAK_THRESHOLD } from '../../services/adaptiveEngineService';
import { useApp } from '../../state/AppContext';

const STATUS_STYLE: Record<MasteryStatus, { label: string; color: string; bg: string }> = {
  active: { label: 'Active', color: 'var(--status-danger)', bg: 'var(--status-danger-bg)' },
  improving: {
    label: 'Improving',
    color: 'var(--status-warning)',
    bg: 'var(--status-warning-bg)',
  },
  resolved: {
    label: 'Resolved',
    color: 'var(--status-positive)',
    bg: 'var(--status-positive-bg)',
  },
};

export function WeaknessDrillQueue() {
  const { runtime, profile, setPracticeTab, setRoute } = useApp();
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
    <div className="space-y-6 max-w-3xl">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Drill my weaknesses</h1>
        <p className="text-sm max-w-[60ch]" style={{ color: 'var(--ink-secondary)' }}>
          Recurring error patterns surface automatically inside daily prompts. Hit 2 clean attempts
          to reach improving, and 4 clean attempts to resolve.
        </p>
      </header>

      {errorMsg ? (
        <p
          role="alert"
          className="text-sm px-4 py-3 rounded-lg"
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            color: 'var(--status-danger)',
          }}
        >
          {errorMsg}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Filter by mastery status"
          className="inline-flex gap-1 p-1 rounded-lg"
          style={{ backgroundColor: 'var(--bg-inset)' }}
        >
          {(['all', 'active', 'improving', 'resolved'] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className="min-h-[36px] px-3 rounded-md text-xs font-medium capitalize cursor-pointer"
              style={{
                backgroundColor: statusFilter === status ? 'var(--bg-surface)' : 'transparent',
                color: statusFilter === status ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                border:
                  statusFilter === status
                    ? '1px solid var(--border-hairline)'
                    : '1px solid transparent',
              }}
            >
              {status}
            </button>
          ))}
        </div>

        <label
          className="inline-flex items-center gap-2 text-xs"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <span>Transfer:</span>
          <select
            value={l1Filter}
            onChange={(e) => setL1Filter(e.target.value as 'all' | L1Transfer)}
            className="min-h-[36px] px-2.5 rounded-lg text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <option value="all">All origins</option>
            <option value="french">French</option>
            <option value="arabic">Arabic</option>
            <option value="darja">Darja</option>
            <option value="none">General English</option>
          </select>
        </label>
      </div>

      {loading ? (
        <section className="surface-card p-6 text-sm" style={{ color: 'var(--ink-secondary)' }}>
          Loading recurring patterns...
        </section>
      ) : filtered.length === 0 ? (
        <section className="surface-card p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <Target
              size={18}
              strokeWidth={1.75}
              style={{ color: 'var(--accent)' }}
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold">No patterns queued yet</h2>
          </div>
          <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
            Run a Writing or Speaking session to automatically populate recurring mistakes and L1
            transfers.
          </p>
          <button
            type="button"
            onClick={() => {
              setPracticeTab('writing');
              setRoute('practice');
            }}
            className="btn-primary"
          >
            Open Writing studio
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const status = STATUS_STYLE[item.masteryStatus];
            const pct = Math.min(
              100,
              Math.round((item.cleanStreak / RESOLVED_STREAK_THRESHOLD) * 100),
            );
            return (
              <article key={item.id} className="surface-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">{item.label}</h2>
                    <p
                      className="text-xs font-mono-metric mt-0.5"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {SKILL_LABELS[item.skill]} · Seen {item.occurrences}x
                      {item.l1Transfer !== 'none' ? ` · ${item.l1Transfer} transfer` : ''}
                    </p>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-full text-xs font-medium"
                    style={{ backgroundColor: status.bg, color: status.color }}
                  >
                    {status.label}
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 text-xs">
                  <div
                    className="p-3 rounded-lg"
                    style={{
                      backgroundColor: 'var(--status-danger-bg)',
                      color: 'var(--status-danger)',
                    }}
                  >
                    <p className="font-medium mb-0.5">Avoid</p>
                    <p className="font-mono-metric">{item.badExample}</p>
                  </div>
                  <div
                    className="p-3 rounded-lg"
                    style={{
                      backgroundColor: 'var(--status-positive-bg)',
                      color: 'var(--status-positive)',
                    }}
                  >
                    <p className="font-medium mb-0.5">Natural</p>
                    <p className="font-mono-metric">{item.goodExample}</p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {item.explanation}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[160px] space-y-1">
                    <div className="flex justify-between text-xs font-mono-metric">
                      <span style={{ color: 'var(--ink-secondary)' }}>Clean streak</span>
                      <span>
                        {item.cleanStreak}/{RESOLVED_STREAK_THRESHOLD}
                      </span>
                    </div>
                    <div
                      className="h-1.5 rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--bg-inset)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: status.color }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleMarkClean(item)}
                    className="btn-secondary"
                  >
                    <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>Log clean drill</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
