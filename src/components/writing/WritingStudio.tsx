import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import type { WritingGradingResult, WritingTone } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { CefrBadge } from '../layout/CefrBadge';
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
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Writing studio</h1>
        <p className="text-sm mt-1 max-w-[60ch]" style={{ color: 'var(--ink-secondary)' }}>
          Write freely without translating word by word. Compare diffs across three tones and catch
          direct French, Arabic, and Darja transfers automatically.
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

      <section className="surface-card p-6 space-y-4">
        <p className="text-sm font-medium leading-snug">{DEFAULT_PROMPT}</p>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="writing-draft-editor" style={{ color: 'var(--ink-secondary)' }}>
              Raw draft
            </label>
            <span className="font-mono-metric" style={{ color: 'var(--ink-secondary)' }}>
              {wordCount} words
            </span>
          </div>
          <textarea
            id="writing-draft-editor"
            rows={5}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full p-3.5 rounded-lg text-sm leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-inset)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono-metric" style={{ color: 'var(--ink-secondary)' }}>
            Target CEFR: {targetCefr} · Tier: FAST_MODEL
          </span>
          <button
            type="button"
            disabled={loading || draft.trim().length < 5}
            onClick={() => void handleAnalyze()}
            className="btn-primary"
          >
            {loading ? 'Analyzing draft...' : 'Analyze & compare tones'}
          </button>
        </div>
      </section>

      {result && activeToneOutput ? (
        <section className="surface-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold">Revision &amp; diff</h2>
              <CefrBadge level={result.rubric.assignedCefr} size="sm" />
            </div>
            <span className="text-xs font-mono-metric" style={{ color: 'var(--ink-secondary)' }}>
              Score {Math.round(result.rubric.overallScore)}/100
            </span>
          </div>

          <div
            role="group"
            aria-label="Rewrite tone"
            className="inline-flex flex-wrap gap-1.5 p-1 rounded-lg"
            style={{ backgroundColor: 'var(--bg-inset)' }}
          >
            {TONE_OPTIONS.map((option) => {
              const active = tone === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTone(option.id)}
                  className="min-h-[40px] px-3.5 rounded-md text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                    border: active ? '1px solid var(--border-hairline)' : '1px solid transparent',
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {activeToneOutput.summary}
            </p>
            <p className="text-sm font-medium leading-relaxed">{activeToneOutput.rewrite}</p>
          </div>

          <WritingDiffView
            original={draft}
            revised={activeToneOutput.rewrite}
            explanations={result.explanations}
          />

          {savedCount > 0 ? (
            <p
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs"
              style={{
                backgroundColor: 'var(--status-positive-bg)',
                color: 'var(--status-positive)',
              }}
            >
              <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>
                Saved {savedCount} recurring pattern(s) to your Weaknesses queue for targeted
                drills.
              </span>
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
