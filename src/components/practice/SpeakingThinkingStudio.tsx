import { Mic, ShieldCheck, Zap } from 'lucide-react';
import { useState } from 'react';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import type { AttemptGradingResult, WordTimestamp } from '../../domain/types';
import { stableId } from '../../lib/hash';
import { uploadRecordingBlob } from '../../lib/storage';
import { cn } from '../../lib/utils';
import type { STTTranscriptResult } from '../../services/adapters/sttAdapter';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
import { useApp } from '../../state/AppContext';
import { AudioRecorder, type RecordingCapture } from '../audio/AudioRecorder';
import { ShadowPlayer } from '../audio/ShadowPlayer';
import { CefrBadge } from '../layout/CefrBadge';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

const SPEAKING_PROMPTS = [
  'Explain a product or habit you changed recently and why the trade-off was worth it.',
  'Walk a teammate through a blocker that depends on two teams agreeing on a deadline.',
];

const THINKING_PROMPTS = [
  'A stakeholder asks for an extra feature two hours before launch. Respond immediately.',
  'Defend remote work or office work in under 20 seconds without hedging.',
];

interface SpeakingThinkingStudioProps {
  initialMode?: 'speaking' | 'thinking';
}

export function SpeakingThinkingStudio({ initialMode = 'speaking' }: SpeakingThinkingStudioProps) {
  const { runtime, profile, getSkillLevel, refreshSkills } = useApp();
  const [mode, setMode] = useState<'speaking' | 'thinking'>(initialMode);
  const [promptIndex, setPromptIndex] = useState(0);
  const [transcriptHint, setTranscriptHint] = useState(
    'Well, um, I think we should do a delay, ... you know, because the release depends of our final QA check.',
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sttResult, setSttResult] = useState<STTTranscriptResult | null>(null);
  const [gradingResult, setGradingResult] = useState<AttemptGradingResult | null>(null);
  const [ttsResult, setTtsResult] = useState<TTSSynthesisResult | null>(null);
  const [storagePath, setStoragePath] = useState<string | null>(null);

  const activePrompts = mode === 'speaking' ? SPEAKING_PROMPTS : THINKING_PROMPTS;
  const activePrompt = activePrompts[promptIndex % activePrompts.length];
  const currentCefr = getSkillLevel(mode)?.cefrLevel ?? 'B1';

  const processCapture = async (capture: RecordingCapture) => {
    if (!profile) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const attemptId = stableId('att');
      const uploaded = capture.blob
        ? await uploadRecordingBlob(profile.id, attemptId, capture.blob)
        : {
            storagePath: `mock-recordings/${profile.id}/${attemptId}.mp4`,
            mimeType: capture.mimeType,
            sizeBytes: 0,
            offlineMock: true,
          };

      const stt = await runtime.stt.transcribe({
        audioBlob: capture.blob,
        audioStoragePath: uploaded.offlineMock ? undefined : uploaded.storagePath,
        rawTranscriptHint: runtime.useMocks ? transcriptHint : undefined,
        durationMs: capture.durationMs,
      });

      setStoragePath(uploaded.storagePath);
      setSttResult(stt);

      const graded = await runtime.grading.gradeAttempt({
        skill: mode,
        sessionType: 'daily',
        prompt: activePrompt,
        transcript: stt.transcriptText,
        fillerCount: stt.fillerCount,
        pauseEvents: stt.pauseEvents,
        responseLatencyMs: mode === 'thinking' ? capture.responseLatencyMs : null,
        targetCefr: currentCefr,
      });

      setGradingResult(graded.result);

      const synthesized = await runtime.grading.synthesizeRewrite(graded.result.nativeRewrite);
      setTtsResult(synthesized);

      await runtime.repository.recordSkillSessionCompletion(
        profile.id,
        mode,
        graded.result.rubric.overallScore,
        graded.result.rubric.assignedCefr,
      );
      await refreshSkills();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze recording right now.');
    } finally {
      setLoading(false);
    }
  };

  const renderAnnotatedTranscript = (words: WordTimestamp[]) => (
    <p className="text-sm leading-7 flex flex-wrap gap-x-1.5 gap-y-1">
      {words.map((word, idx) => {
        const prev = idx > 0 ? words[idx - 1] : null;
        const gap = prev ? word.startMs - prev.endMs : 0;
        return (
          <span key={`${word.word}-${idx}`} className="inline-flex items-center gap-1.5">
            {gap >= PAUSE_EVENT_THRESHOLD_MS ? (
              <span className="px-1.5 py-0.5 rounded-[5px] text-[11px] font-mono-metric bg-[var(--bg-inset)] text-[var(--ink-secondary)] border border-[var(--border-hairline)]">
                {(gap / 1000).toFixed(1)}s pause
              </span>
            ) : null}
            <span
              className={
                word.isFiller
                  ? 'px-1.5 py-0.5 rounded-[5px] font-medium bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
                  : undefined
              }
            >
              {word.word}
            </span>
          </span>
        );
      })}
    </p>
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em]">
            {mode === 'speaking' ? 'Speaking studio' : 'Thinking in English drill'}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-[56ch]">
            {mode === 'speaking'
              ? 'Fillers and pauses are preserved so you can hear and tighten real hesitation points.'
              : 'Short countdown forces immediate English reflexes with zero mental L1 translation.'}
          </p>
        </div>

        <div className="inline-flex rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1 shrink-0">
          <button
            type="button"
            aria-pressed={mode === 'speaking'}
            onClick={() => {
              setMode('speaking');
              setGradingResult(null);
              setSttResult(null);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[6px] text-xs font-medium cursor-pointer transition-colors',
              mode === 'speaking'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-[var(--ink-secondary)] border border-transparent hover:text-[var(--ink-primary)]',
            )}
          >
            <Mic size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Speaking</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === 'thinking'}
            onClick={() => {
              setMode('thinking');
              setGradingResult(null);
              setSttResult(null);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[6px] text-xs font-medium cursor-pointer transition-colors',
              mode === 'thinking'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-[var(--ink-secondary)] border border-transparent hover:text-[var(--ink-primary)]',
            )}
          >
            <Zap size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Thinking</span>
          </button>
        </div>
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
        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <Badge variant="accent" className="font-mono-metric text-[11px]">
                Target {currentCefr}
              </Badge>
              <h2 className="text-lg font-semibold leading-snug tracking-[-0.015em]">
                {activePrompt}
              </h2>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPromptIndex((prev) => prev + 1);
                setGradingResult(null);
                setSttResult(null);
                setTtsResult(null);
              }}
              className="shrink-0"
            >
              Next prompt
            </Button>
          </div>

          <AudioRecorder
            promptKey={`${mode}-${promptIndex}`}
            maxSeconds={60}
            countdownSeconds={mode === 'thinking' ? 20 : undefined}
            disabled={loading}
            onComplete={(capture) => void processCapture(capture)}
          />

          {runtime.useMocks ? (
            <div className="space-y-1.5">
              <Label
                htmlFor="stt-mock-input"
                className="text-xs font-medium text-[var(--ink-secondary)]"
              >
                Offline STT transcript sample (preserves fillers &amp; <code>...</code> pauses)
              </Label>
              <Textarea
                id="stt-mock-input"
                rows={2}
                value={transcriptHint}
                onChange={(e) => setTranscriptHint(e.target.value)}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {loading ? (
        <Card>
          <CardContent className="p-6 text-sm text-[var(--ink-secondary)]">
            Transcribing fillers, measuring pauses, and grading accent-neutrally...
          </CardContent>
        </Card>
      ) : null}

      {sttResult && gradingResult ? (
        <section className="space-y-4">
          <Card>
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">Annotated transcript</h2>
                  <p className="text-xs font-mono-metric text-[var(--ink-tertiary)] mt-0.5">
                    Fillers: {sttResult.fillerCount} · Pauses (&gt;= {PAUSE_EVENT_THRESHOLD_MS}ms):{' '}
                    {sttResult.pauseEvents.length}
                    {storagePath ? ` · Stored: ${storagePath}` : ''}
                  </p>
                </div>
                <CefrBadge level={gradingResult.rubric.assignedCefr} />
              </div>

              {renderAnnotatedTranscript(sttResult.words)}

              {gradingResult.latencyAssessment ? (
                <div
                  className={cn(
                    'p-3.5 rounded-[var(--radius-control)] border text-sm',
                    gradingResult.latencyAssessment.band === 'instinctive'
                      ? 'bg-[var(--status-positive-bg)] border-[var(--status-positive-border)] text-[var(--status-positive)]'
                      : 'bg-[var(--status-warning-bg)] border-[var(--status-warning-border)] text-[var(--status-warning)]',
                  )}
                >
                  <p className="font-medium font-mono-metric text-xs">
                    {gradingResult.latencyAssessment.label}
                  </p>
                  <p className="text-xs mt-0.5">{gradingResult.latencyAssessment.coachingTip}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold">Natural native rewrite</h2>
                <p className="text-sm leading-relaxed text-[var(--ink-primary)]">
                  {gradingResult.nativeRewrite}
                </p>
              </div>

              <ShadowPlayer
                text={gradingResult.nativeRewrite}
                synthesis={ttsResult}
                onRequestSynthesize={() =>
                  runtime.grading.synthesizeRewrite(gradingResult.nativeRewrite)
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold">Accent-neutral rubric</h2>
                <span className="font-mono-metric text-sm font-semibold">
                  {Math.round(gradingResult.rubric.overallScore)}/100
                </span>
              </div>
              <p className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                <ShieldCheck
                  size={14}
                  strokeWidth={1.75}
                  className="text-[var(--accent)] shrink-0"
                  aria-hidden="true"
                />
                <span>{gradingResult.rubric.accentNeutralNote}</span>
              </p>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                {[
                  {
                    label: 'Intelligibility',
                    value: gradingResult.rubric.dimensions.intelligibility,
                  },
                  {
                    label: 'Fluency & pacing',
                    value: gradingResult.rubric.dimensions.fluencyAndPacing,
                  },
                  {
                    label: 'Natural phrasing',
                    value: gradingResult.rubric.dimensions.naturalPhrasing,
                  },
                  {
                    label: 'Lexical range',
                    value: gradingResult.rubric.dimensions.lexicalGrammarRange,
                  },
                ].map((dim) => (
                  <div key={dim.label} className="surface-inset p-3.5">
                    <dt className="text-xs text-[var(--ink-secondary)]">{dim.label}</dt>
                    <dd className="font-mono-metric text-lg font-semibold mt-1">
                      {Math.round(dim.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
