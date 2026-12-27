import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import type { WritingGradingResult, WritingTone } from '../../domain/types';
import { cn } from '../../lib/utils';
import { useApp } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { Badge } from '../ui/badge';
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
    <div className="space-y-5 surface-enter">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em]">Writing studio</h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
            Draft natural responses, compare three native tones, and spot French, Arabic, and Darja
            transfer patterns inline.
          </p>
        </div>
        <Badge
          variant="outline"
          className="font-mono-metric text-[11px] bg-[var(--bg-surface)] self-start sm:self-auto shrink-0"
        >
          Target {targetCefr} · FAST_MODEL
        </Badge>
      </header>

      {errorMsg ? (
        <p
          role="alert"
          className="text-sm px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
        >
          {errorMsg}
        </p>
      ) : null}

      {/* Full-Width Prompt Bar */}
      <Card>
        <CardContent className="p-4 sm:px-5 sm:py-4">
          <p className="text-sm font-medium leading-snug text-[var(--ink-primary)]">
            {DEFAULT_PROMPT}
          </p>
        </CardContent>
      </Card>

      {/* Stitch 2-Column Split Editor + Diff Studio */}
      <div
        className={cn(
          'grid gap-5 items-start',
          result && activeToneOutput ? 'lg:grid-cols-[0.88fr_1.12fr]' : 'max-w-3xl',
        )}
      >
        <Card className="min-w-0">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <Label
                htmlFor="writing-draft-editor"
                className="text-sm font-semibold text-[var(--ink-primary)]"
              >
                Raw draft
              </Label>
              <span className="font-mono-metric text-[var(--ink-tertiary)]">{wordCount} words</span>
            </div>

            <Textarea
              id="writing-draft-editor"
              rows={7}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />

            <Button
              className="w-full"
              disabled={loading || draft.trim().length < 5}
              onClick={() => void handleAnalyze()}
            >
              {loading ? 'Analyzing draft...' : 'Analyze & compare tones'}
            </Button>
          </CardContent>
        </Card>

        {result && activeToneOutput ? (
          <Card className="min-w-0">
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CefrBadge level={result.rubric.assignedCefr} size="sm" />
                  <span className="font-mono-metric text-lg font-semibold leading-none">
                    {Math.round(result.rubric.overallScore)}
                    <span className="text-xs font-normal text-[var(--ink-tertiary)]"> / 100</span>
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Rewrite tone"
                  className="inline-flex flex-wrap gap-0.5 p-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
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
                          'min-h-[34px] px-3 rounded-[var(--radius-thumb)] text-xs font-medium cursor-pointer border transition-colors duration-100',
                          active
                            ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                            : 'bg-transparent text-[var(--ink-secondary)] border-transparent hover:text-[var(--ink-primary)]',
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-[var(--ink-tertiary)]">{activeToneOutput.summary}</p>
                <p className="text-sm font-medium leading-relaxed text-[var(--ink-primary)]">
                  {activeToneOutput.rewrite}
                </p>
              </div>

              <WritingDiffView
                original={draft}
                revised={activeToneOutput.rewrite}
                explanations={result.explanations}
              />

              {savedCount > 0 ? (
                <p className="flex items-center gap-2 px-3.5 py-2.5 rounded-[var(--radius-control)] border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-xs text-[var(--on-positive-soft)]">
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
    </div>
  );
}
