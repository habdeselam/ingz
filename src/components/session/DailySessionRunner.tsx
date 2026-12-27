import { CheckCircle2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { DailySessionPlan, SkillType } from '../../domain/types';
import type { LevelUpRetestOutcome } from '../../services/adaptiveEngineService';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';

interface DailySessionRunnerProps {
  activeRetestSkill: SkillType | null;
  onClearRetest: () => void;
}

export function DailySessionRunner({ activeRetestSkill, onClearRetest }: DailySessionRunnerProps) {
  const { runtime, profile, setPracticeTab, setRoute, refreshSkills } = useApp();
  const [plan, setPlan] = useState<DailySessionPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [retestText, setRetestText] = useState('');
  const [retestOutcome, setRetestOutcome] = useState<LevelUpRetestOutcome | null>(null);
  const [gradingRetest, setGradingRetest] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerateDaily = async () => {
    if (!profile) return;
    setErrorMsg(null);
    setLoadingPlan(true);
    try {
      const built = await runtime.adaptive.buildDailySession(profile.id);
      setPlan(built);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to build daily session.');
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleRunRetest = async () => {
    if (!profile || !activeRetestSkill) return;
    setErrorMsg(null);
    setGradingRetest(true);
    try {
      const outcome = await runtime.adaptive.runLevelUpRetest(profile.id, activeRetestSkill, {
        transcriptOrText:
          retestText.trim() ||
          'Although the deadline tightened unexpectedly, we isolated the core blocker, shipped a reversible patch, and protected long-term reliability without cutting corners.',
        fillerCount: 0,
        responseLatencyMs: activeRetestSkill === 'thinking' ? 1100 : null,
      });
      setRetestOutcome(outcome);
      await refreshSkills();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grade re-test right now.');
    } finally {
      setGradingRetest(false);
    }
  };

  return (
    <div className="space-y-4">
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

      {activeRetestSkill ? (
        <section className="surface-card p-5 space-y-4" style={{ borderColor: 'var(--accent)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                {SKILL_LABELS[activeRetestSkill]} level-up re-test
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                Uses EVAL_MODEL. Promotion requires overall &gt;= 80 and all sub-scores &gt;= 70.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRetestOutcome(null);
                onClearRetest();
              }}
              className="btn-secondary"
            >
              Close
            </button>
          </div>

          {!retestOutcome ? (
            <>
              <textarea
                rows={3}
                value={retestText}
                onChange={(e) => setRetestText(e.target.value)}
                aria-label="Level-up re-test response"
                placeholder="Respond directly in English — weigh a trade-off and recommend one action..."
                className="w-full p-3 rounded-lg text-sm"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
              <button
                type="button"
                disabled={gradingRetest}
                onClick={() => void handleRunRetest()}
                className="btn-primary"
              >
                {gradingRetest ? 'Evaluating...' : 'Submit re-test'}
              </button>
            </>
          ) : (
            <div className="surface-inset p-4 space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  size={18}
                  strokeWidth={1.75}
                  style={{ color: 'var(--status-positive)' }}
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold capitalize">
                  {retestOutcome.decision.outcome} ({retestOutcome.decision.previousCefr} →{' '}
                  {retestOutcome.decision.newCefr})
                </span>
              </div>
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {retestOutcome.decision.rationale} · Score {retestOutcome.overallScore}/100 ·
                Counter reset to 0.
              </p>
            </div>
          )}
        </section>
      ) : null}

      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Today&apos;s adaptive session</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
              Combines CEFR tiers, interests, active mistakes, and 2-year anti-redundancy checks
              (cosine similarity &lt; 0.85).
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPlan}
            onClick={() => void handleGenerateDaily()}
            className="btn-primary shrink-0"
          >
            <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {loadingPlan ? 'Building...' : plan ? 'Regenerate unseen' : 'Build daily session'}
            </span>
          </button>
        </div>

        {plan ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {plan.items.map((item) => (
              <div
                key={item.itemKey}
                className="surface-inset p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-metric font-semibold">
                      {SKILL_LABELS[item.skill]}
                    </span>
                    <CefrBadge level={item.targetCefr} size="sm" />
                  </div>
                  <p className="text-sm font-medium capitalize leading-snug">{item.title}</p>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    {item.promptText}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPracticeTab(item.skill as PracticeTab);
                    setRoute('practice');
                  }}
                  className="btn-secondary w-full"
                >
                  Start {SKILL_LABELS[item.skill]}
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
