import { CheckCircle2, Headphones, Mic, PenLine, Zap } from 'lucide-react';
import { useState } from 'react';
import type { WritingGradingResult, WritingTone } from '../../domain/types';
import { cn } from '../../lib/utils';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { SkillProgressRing } from '../ui/gauges';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { WritingDiffView } from './WritingDiffView';

const TONE_OPTIONS: ReadonlyArray<{ id: WritingTone; label: string }> = [
  { id: 'conversational', label: 'Conversational' },
  { id: 'concise', label: 'Concise' },
  { id: 'professional', label: 'Professional' },
];

const STUDIO_SWITCH: ReadonlyArray<{ id: PracticeTab; label: string; icon: typeof Headphones }> = [
  { id: 'listening', label: 'Listening', icon: Headphones },
  { id: 'speaking', label: 'Speaking', icon: Mic },
  { id: 'thinking', label: 'Thinking', icon: Zap },
  { id: 'writing', label: 'Writing', icon: PenLine },
];

const DEFAULT_PROMPT =
  'Send a short update to your team explaining how long you have worked on this release and what the launch date depends on.';

export function WritingStudio() {
  const { runtime, profile, getSkillLevel, refreshSkills, setPracticeTab } = useApp();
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
    <div className="space-y-6">
      {/* Persistent 4-Skill Studio Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Practice studio switcher"
          className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex gap-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)] p-1"
        >
          {STUDIO_SWITCH.map((item) => {
            const Icon = item.icon;
            const active = item.id === 'writing';
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPracticeTab(item.id)}
                className={cn(
                  'inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[36px] px-2 sm:px-4 rounded-full text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap',
                  active
                    ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                )}
              >
                <Icon
                  size={13}
                  strokeWidth={2}
                  className="hidden sm:inline shrink-0"
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <Badge variant="outline" className="font-mono-metric">
          Target {targetCefr} · FAST_MODEL
        </Badge>
      </div>

      <header className="space-y-1.5">
        <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
          Editorial diff desk · 3 native tones
        </p>
        <h1 className="font-display text-[2.15rem] sm:text-[2.6rem] font-semibold tracking-[-0.032em] leading-[1.06]">
          Writing studio
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
          Draft freely, switch between three native tones, and catch French, Arabic, and Darja
          transfers automatically.
        </p>
      </header>

      {errorMsg ? (
        <p
          role="alert"
          className="text-sm font-medium px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
        >
          {errorMsg}
        </p>
      ) : null}

      <Card>
        <CardContent className="p-5 sm:p-6">
          <p className="font-mono-metric text-[11px] font-medium text-[var(--on-vermilion-soft)] mb-1.5">
            Prompt
          </p>
          <p className="font-display text-[1.15rem] sm:text-[1.28rem] font-semibold leading-snug text-[var(--ink-primary)]">
            {DEFAULT_PROMPT}
          </p>
        </CardContent>
      </Card>

      <div
        className={cn(
          'grid gap-6 items-start',
          result && activeToneOutput ? 'lg:grid-cols-[0.88fr_1.12fr]' : 'max-w-3xl',
        )}
      >
        <Card className="min-w-0">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <Label
                htmlFor="writing-draft-editor"
                className="font-display text-xl font-semibold text-[var(--ink-primary)]"
              >
                Raw draft
              </Label>
              <Badge variant="outline" className="font-mono-metric">
                {wordCount} words
              </Badge>
            </div>

            <Textarea
              id="writing-draft-editor"
              rows={7}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />

            <Button
              variant="vermilion"
              size="lg"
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
            <CardContent className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SkillProgressRing
                    value={result.rubric.overallScore}
                    size={58}
                    strokeWidth={6}
                    color="var(--vermilion)"
                  >
                    <span className="font-mono-metric text-sm font-semibold">
                      {Math.round(result.rubric.overallScore)}
                    </span>
                  </SkillProgressRing>
                  <div className="space-y-1">
                    <CefrBadge level={result.rubric.assignedCefr} size="sm" />
                    <p className="text-xs font-medium text-[var(--ink-tertiary)]">
                      Editorial diff output
                    </p>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label="Rewrite tone"
                  className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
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
                          'min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap',
                          active
                            ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[var(--ink-tertiary)]">
                  {activeToneOutput.summary}
                </p>
                <p className="font-display text-[1.15rem] sm:text-[1.25rem] font-medium leading-relaxed text-[var(--ink-primary)]">
                  {activeToneOutput.rewrite}
                </p>
              </div>

              <WritingDiffView
                original={draft}
                revised={activeToneOutput.rewrite}
                explanations={result.explanations}
              />

              {savedCount > 0 ? (
                <p className="flex items-center gap-2 px-4 py-3 rounded-full border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-xs font-semibold text-[var(--on-positive-soft)]">
                  <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" />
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
