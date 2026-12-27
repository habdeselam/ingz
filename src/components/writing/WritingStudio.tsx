import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import type { WritingGradingResult, WritingTone } from '../../domain/types';
import { cn } from '../../lib/utils';
import { useApp } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { WritingDiffView } from './WritingDiffView';

const TONE_OPTIONS: ReadonlyArray<{ id: WritingTone; label: string }> = [
  { id: 'conversational', label: 'Conversational' },
  { id: 'concise', label: 'Concise' },
  { id: 'professional', label: 'Professional' },
];

const DEFAULT_PROMPT =
  'Send a short update to your team explaining how long you have worked on this release and what the launch date depends on.';

export function WritingStudio() {
  const { runtime, profile, getSkillLevel, refreshSkills } = useApp();
  const [draft, setDraft] = useState(
    'I am agree with the team. I have worked on this project since three years and the release depends of our final QA informations.',
  );
  const [tone, setTone] = useState<WritingTone>('conversational');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<WritingGradingResult | null>(null);
  const [savedCount, setSavedCount] = useState(0);

  const wordCount = draft.trim().length === 0 ? 0 : draft.trim().split(/\s+/).length;
  const targetCefr = getSkillLevel('writing')?.cefrLevel ?? 'B2';

  const handleAnalyze = async () => {
    if (!profile || draft.trim().length < 5) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const graded = await runtime.grading.gradeWriting(draft, DEFAULT_PROMPT, targetCefr, 'daily');
      setResult(graded.result);

      if (graded.result.detectedMistakes.length > 0) {
        await runtime.adaptive.recordMistakes(
          profile.id,
          'writing',
          graded.result.detectedMistakes,
        );
        setSavedCount(graded.result.detectedMistakes.length);
      } else {
        setSavedCount(0);
      }

      await runtime.repository.recordSkillSessionCompletion(
        profile.id,
        'writing',
        graded.result.rubric.overallScore,
        graded.result.rubric.assignedCefr,
      );
      await refreshSkills();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze draft right now.');
    } finally {
      setLoading(false);
    }
  };

  const activeToneOutput = result ? result.tones[tone] : null;

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="space-y-1">
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em]">Writing studio</h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
          Write freely without translating word by word. Compare diffs across three tones and catch
          direct French, Arabic, and Darja transfers automatically.
        </p>
      </header>

      {errorMsg ? (
        <p
          role="alert"
          className="text-sm px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]"
        >
          {errorMsg}
        </p>
      ) : null}

      <Card>
        <CardContent className="p-5 sm:p-6 space-y-4">
          <p className="text-sm font-medium leading-snug">{DEFAULT_PROMPT}</p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <Label
                htmlFor="writing-draft-editor"
                className="text-xs font-medium text-[var(--ink-secondary)]"
              >
                Raw draft
              </Label>
              <span className="font-mono-metric text-[var(--ink-tertiary)]">{wordCount} words</span>
            </div>
            <Textarea
              id="writing-draft-editor"
              rows={5}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-mono-metric text-[var(--ink-tertiary)]">
              Target CEFR: {targetCefr} · Tier: FAST_MODEL
            </span>
            <Button
              disabled={loading || draft.trim().length < 5}
              onClick={() => void handleAnalyze()}
            >
              {loading ? 'Analyzing draft...' : 'Analyze & compare tones'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {result && activeToneOutput ? (
        <Card>
          <CardContent className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-semibold">Revision &amp; diff</h2>
                <CefrBadge level={result.rubric.assignedCefr} size="sm" />
              </div>
              <span className="text-xs font-mono-metric text-[var(--ink-secondary)]">
                Score {Math.round(result.rubric.overallScore)}/100
              </span>
            </div>

            <div
              role="group"
              aria-label="Rewrite tone"
              className="inline-flex flex-wrap gap-1 p-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              {TONE_OPTIONS.map((option) => {
                const active = tone === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTone(option.id)}
                    className={cn(
                      'min-h-[38px] px-3.5 rounded-[6px] text-xs font-medium cursor-pointer border transition-colors',
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--accent)] border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                        : 'bg-transparent text-[var(--ink-secondary)] border-transparent hover:text-[var(--ink-primary)]',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--ink-secondary)]">{activeToneOutput.summary}</p>
              <p className="text-sm font-medium leading-relaxed">{activeToneOutput.rewrite}</p>
            </div>

            <WritingDiffView
              original={draft}
              revised={activeToneOutput.rewrite}
              explanations={result.explanations}
            />

            {savedCount > 0 ? (
              <p className="flex items-center gap-2 px-3.5 py-2.5 rounded-[var(--radius-control)] border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-xs text-[var(--status-positive)]">
                <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Saved {savedCount} recurring pattern(s) to your Weaknesses queue for targeted
                  drills.
                </span>
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
