import { CheckCircle2, Headphones, Mic, PenLine, RefreshCw, Zap } from 'lucide-react';
import { useState } from 'react';
import { SKILL_LABELS } from '../../domain/cefr';
import type { DailySessionPlan, SkillType } from '../../domain/types';
import type { LevelUpRetestOutcome } from '../../services/adaptiveEngineService';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Textarea } from '../ui/textarea';

const SKILL_ICON_META: Record<
  SkillType,
  { icon: typeof Headphones; color: string; bg: string; border: string }
> = {
  listening: {
    icon: Headphones,
    color: 'var(--skill-listening)',
    bg: 'var(--skill-listening-bg)',
    border: 'var(--skill-listening-border)',
  },
  speaking: {
    icon: Mic,
    color: 'var(--skill-speaking)',
    bg: 'var(--skill-speaking-bg)',
    border: 'var(--skill-speaking-border)',
  },
  thinking: {
    icon: Zap,
    color: 'var(--skill-thinking)',
    bg: 'var(--skill-thinking-bg)',
    border: 'var(--skill-thinking-border)',
  },
  writing: {
    icon: PenLine,
    color: 'var(--skill-writing)',
    bg: 'var(--skill-writing-bg)',
    border: 'var(--skill-writing-border)',
  },
};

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
          className="text-sm font-medium px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
        >
          {errorMsg}
        </p>
      ) : null}

      {activeRetestSkill ? (
        <Card className="border-[var(--vermilion-border)]">
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">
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
                <Button
                  variant="vermilion"
                  disabled={gradingRetest}
                  onClick={() => void handleRunRetest()}
                >
                  {gradingRetest ? 'Evaluating...' : 'Submit re-test'}
                </Button>
              </>
            ) : (
              <div className="surface-inset p-4 space-y-1.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    size={18}
                    strokeWidth={2}
                    className="text-[var(--on-positive-soft)]"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-bold capitalize">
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
        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="font-display text-xl font-semibold tracking-[-0.02em]">
                Today&apos;s adaptive session
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                Four unseen drills blended from your CEFR levels, interests, and weak spots.
              </p>
            </div>
            <Button
              variant={isPrimary ? 'default' : 'secondary'}
              disabled={loadingPlan}
              onClick={() => void handleGenerateDaily()}
              className="w-full sm:w-auto shrink-0"
            >
              <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
              <span>
                {loadingPlan ? 'Building...' : plan ? 'Regenerate unseen' : 'Build daily session'}
              </span>
            </Button>
          </div>

          {plan ? (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {plan.items.map((item) => {
                const meta = SKILL_ICON_META[item.skill];
                const Icon = meta.icon;
                return (
                  <button
                    key={item.itemKey}
                    type="button"
                    onClick={() => {
                      setPracticeTab(item.skill as PracticeTab);
                      setRoute('practice');
                    }}
                    className="group text-left rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] hover:border-[var(--border-strong)] p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all duration-150 hover:-translate-y-[2px]"
                  >
                    <div className="space-y-2.5 w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-full border"
                          style={{
                            color: meta.color,
                            backgroundColor: meta.bg,
                            borderColor: meta.border,
                          }}
                          aria-hidden="true"
                        >
                          <Icon size={14} strokeWidth={2} />
                        </span>
                        <span className="font-mono-metric text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]">
                          {item.targetCefr}
                        </span>
                      </div>
                      <p className="text-[13px] font-bold capitalize leading-snug text-[var(--ink-primary)] line-clamp-2">
                        {item.title}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--ink-secondary)] line-clamp-2">
                        {item.promptText}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
