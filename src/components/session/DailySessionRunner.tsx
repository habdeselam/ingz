import { CheckCircle2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { DailySessionPlan, SkillType } from '../../domain/types';
import type { LevelUpRetestOutcome } from '../../services/adaptiveEngineService';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Textarea } from '../ui/textarea';

interface DailySessionRunnerProps {
  activeRetestSkill: SkillType | null;
  onClearRetest: () => void;
  isPrimary?: boolean;
}

export function DailySessionRunner({
  activeRetestSkill,
  onClearRetest,
  isPrimary = true,
}: DailySessionRunnerProps) {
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
          className="text-sm px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]"
        >
          {errorMsg}
        </p>
      ) : null}

      {activeRetestSkill ? (
        <Card className="border-[var(--accent-border)]">
          <CardContent className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">
                  {SKILL_LABELS[activeRetestSkill]} level-up re-test
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  Promotion requires overall &gt;= 80 and all sub-scores &gt;= 70.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setRetestOutcome(null);
                  onClearRetest();
                }}
              >
                Close
              </Button>
            </div>

            {!retestOutcome ? (
              <>
                <Textarea
                  rows={3}
                  value={retestText}
                  onChange={(e) => setRetestText(e.target.value)}
                  aria-label="Level-up re-test response"
                  placeholder="Respond directly in English — weigh a trade-off and recommend one action..."
                />
                <Button disabled={gradingRetest} onClick={() => void handleRunRetest()}>
                  {gradingRetest ? 'Evaluating...' : 'Submit re-test'}
                </Button>
              </>
            ) : (
              <div className="surface-inset p-4 space-y-1.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    size={17}
                    strokeWidth={1.75}
                    className="text-[var(--status-positive)]"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold capitalize">
                    {retestOutcome.decision.outcome} ({retestOutcome.decision.previousCefr} →{' '}
                    {retestOutcome.decision.newCefr})
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {retestOutcome.decision.rationale} · Score {retestOutcome.overallScore}/100 ·
                  Counter reset to 0.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold tracking-[-0.015em]">
                Today&apos;s adaptive session
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] max-w-[60ch]">
                Blends your CEFR levels, interests, active mistakes, and 2-year anti-redundancy
                checks so prompts never repeat.
              </p>
            </div>
            <Button
              variant={isPrimary ? 'default' : 'secondary'}
              disabled={loadingPlan}
              onClick={() => void handleGenerateDaily()}
              className="shrink-0"
            >
              <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {loadingPlan ? 'Building...' : plan ? 'Regenerate unseen' : 'Build daily session'}
              </span>
            </Button>
          </div>

          {plan ? (
            <div className="grid gap-3 sm:grid-cols-2 pt-1">
              {plan.items.map((item) => (
                <div
                  key={item.itemKey}
                  className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-metric font-semibold text-[var(--ink-secondary)]">
                        {SKILL_LABELS[item.skill]}
                      </span>
                      <CefrBadge level={item.targetCefr} size="sm" />
                    </div>
                    <p className="text-sm font-medium capitalize leading-snug">{item.title}</p>
                    <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {item.promptText}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setPracticeTab(item.skill as PracticeTab);
                      setRoute('practice');
                    }}
                    className="w-full"
                  >
                    Start {SKILL_LABELS[item.skill]}
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
