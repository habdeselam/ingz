import { Bookmark, CheckCircle2, Headphones, Lock, Mic, PenLine, Zap } from 'lucide-react';
import { useState } from 'react';
import type { WritingGradingResult, WritingTone } from '../../domain/types';
import { stableId } from '../../lib/hash';
import { cn } from '../../lib/utils';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { SkillProgressRing } from '../ui/gauges';
import { Input } from '../ui/input';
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
  const { runtime, profile, getSkillLevel, refreshSkills, navigate, setPracticeTab } = useApp();
  const [draft, setDraft] = useState(
    'I am agree with the team. I have worked on this project since three years and the release depends of our final QA informations.',
  );
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [outlineBullets, setOutlineBullets] = useState<[string, string, string]>(['', '', '']);
  const [tone, setTone] = useState<WritingTone>('conversational');
  const [feedbackTab, setFeedbackTab] = useState<'repair' | 'tone'>('repair');
  const [gateStep, setGateStep] = useState<'inspect' | 'rewrite' | 'unlocked'>('inspect');
  const [memoryRewrite, setMemoryRewrite] = useState('');
  const [uptakeHits, setUptakeHits] = useState<{ hit: number; total: number } | null>(null);
  const [pinnedChunk, setPinnedChunk] = useState<string | null>(null);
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
      setFeedbackTab('repair');
      setGateStep('inspect');
      setMemoryRewrite('');
      setUptakeHits(null);
      setPinnedChunk(null);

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

  const handlePinChunk = async () => {
    if (!profile || !result) return;
    const chunkText = result.tones[tone].suggestedChunk?.trim();
    if (!chunkText) return;
    const now = Date.now();
    await runtime.repository.upsertActiveChunk({
      id: stableId('chk'),
      userId: profile.id,
      chunkText,
      sourceSkill: 'writing',
      sourceTone: tone,
      contextNote: `Pinned from ${tone} rewrite`,
      status: 'queued',
      eligibleAfter: new Date(now + 3 * 86_400_000).toISOString(),
      expiresAt: new Date(now + 8 * 86_400_000).toISOString(),
      timesReused: 0,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    });
    setPinnedChunk(chunkText);
  };

  const handleSubmitMemoryRewrite = () => {
    if (!result) return;
    const repairs = (result.focusedRepairs ?? result.explanations).slice(0, 3);
    const lower = memoryRewrite.toLowerCase();
    const hit = repairs.filter((r) =>
      r.revised
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 2)
        .some((w) => lower.includes(w)),
    ).length;
    setUptakeHits({ hit, total: repairs.length });
    setGateStep('unlocked');
  };

  const activeToneOutput = result ? result.tones[tone] : null;
  const focusedRepairs = result ? (result.focusedRepairs ?? result.explanations).slice(0, 3) : [];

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
          Editorial diff desk · Active uptake gate
        </p>
        <h1 className="font-display text-[2.15rem] sm:text-[2.6rem] font-semibold tracking-[-0.032em] leading-[1.06]">
          Writing studio
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
          Inspect up to 3 focused fixes, pin 1 collocation for 3–8 day reuse, and unlock your CEFR
          score via a blind memory rewrite.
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
        <CardContent className="p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono-metric text-[11px] font-medium text-[var(--on-vermilion-soft)] mb-1">
                Prompt
              </p>
              <p className="font-display text-[1.15rem] sm:text-[1.28rem] font-semibold leading-snug text-[var(--ink-primary)]">
                {DEFAULT_PROMPT}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setOutlineOpen((prev) => !prev)}>
              {outlineOpen ? 'Hide 60s outline' : '60s keyword outline'}
            </Button>
          </div>
          {outlineOpen ? (
            <div className="grid gap-2 sm:grid-cols-3 pt-2">
              {outlineBullets.map((val, idx) => (
                <Input
                  key={idx}
                  aria-label={`Outline keyword ${idx + 1}`}
                  placeholder={`Key point ${idx + 1}`}
                  value={val}
                  onChange={(e) => {
                    const next: [string, string, string] = [...outlineBullets] as [
                      string,
                      string,
                      string,
                    ];
                    next[idx] = e.target.value;
                    setOutlineBullets(next);
                  }}
                />
              ))}
            </div>
          ) : null}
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
              {/* Delayed CEFR Score Reveal Banner */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                {gateStep === 'unlocked' ? (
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
                        Score unlocked
                        {uptakeHits
                          ? ` · ${uptakeHits.hit}/${uptakeHits.total} repairs applied`
                          : ''}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--ink-secondary)]">
                    <Lock
                      size={15}
                      className="text-[var(--vermilion)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>CEFR score locked — complete the blind micro-rewrite to unlock</span>
                  </div>
                )}

                {gateStep !== 'rewrite' ? (
                  <div
                    role="tablist"
                    aria-label="Feedback view"
                    className="inline-flex gap-1 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={feedbackTab === 'repair'}
                      onClick={() => setFeedbackTab('repair')}
                      className={cn(
                        'min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap',
                        feedbackTab === 'repair'
                          ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                      )}
                    >
                      Focused Repair Diff ({focusedRepairs.length} / 3)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={feedbackTab === 'tone'}
                      onClick={() => setFeedbackTab('tone')}
                      className={cn(
                        'min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap',
                        feedbackTab === 'tone'
                          ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                      )}
                    >
                      Tone Upgrades
                    </button>
                  </div>
                ) : null}
              </div>

              {gateStep === 'rewrite' ? (
                <div className="space-y-4">
                  <div className="surface-inset p-4 space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--ink-primary)]">
                      Diff hidden — rewrite from memory
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Reconstruct the corrected sentences
                      {pinnedChunk ? ` and include "${pinnedChunk}"` : ''}.
                    </p>
                  </div>

                  <Textarea
                    rows={4}
                    aria-label="Blind micro-rewrite"
                    value={memoryRewrite}
                    onChange={(e) => setMemoryRewrite(e.target.value)}
                    placeholder="Type the corrected version from memory..."
                  />

                  <div className="flex flex-wrap justify-between gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setGateStep('inspect')}>
                      Peek at diff
                    </Button>
                    <Button
                      variant="vermilion"
                      onClick={handleSubmitMemoryRewrite}
                      disabled={memoryRewrite.trim().length < 5}
                    >
                      Submit &amp; unlock CEFR score
                    </Button>
                  </div>
                </div>
              ) : feedbackTab === 'repair' ? (
                <WritingDiffView
                  original={draft}
                  revised={activeToneOutput.rewrite}
                  explanations={result.explanations}
                  focusedRepairs={result.focusedRepairs}
                />
              ) : (
                <div className="space-y-4">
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

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[var(--ink-tertiary)]">
                      {activeToneOutput.summary}
                    </p>
                    <p className="font-display text-[1.15rem] sm:text-[1.25rem] font-medium leading-relaxed text-[var(--ink-primary)]">
                      {activeToneOutput.rewrite}
                    </p>
                  </div>

                  {activeToneOutput.suggestedChunk ? (
                    <div className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--ink-secondary)]">
                        Reusable phrase:{' '}
                        <strong className="font-mono-metric text-[var(--ink-primary)]">
                          &ldquo;{activeToneOutput.suggestedChunk}&rdquo;
                        </strong>
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => void handlePinChunk()}>
                        <Bookmark size={13} strokeWidth={2} aria-hidden="true" />
                        <span>
                          {pinnedChunk === activeToneOutput.suggestedChunk
                            ? 'Pinned for 3–8d reuse'
                            : 'Pin chunk (3–8d reuse)'}
                        </span>
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}

              {gateStep === 'inspect' ? (
                <Button
                  variant="vermilion"
                  className="w-full"
                  onClick={() => setGateStep('rewrite')}
                >
                  Lock It In (Hide Diff &amp; Rewrite)
                </Button>
              ) : null}

              {gateStep === 'unlocked' ? (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">
                    Turn your repaired draft into spontaneous speech:
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate('practice', { practiceTab: 'speaking' })}
                  >
                    <Mic size={13} strokeWidth={2} aria-hidden="true" />
                    <span>Defend aloud (60s)</span>
                  </Button>
                </div>
              ) : null}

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
