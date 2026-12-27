import { Headphones, Mic, PenLine, ShieldCheck, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import type { AttemptGradingResult, WordTimestamp } from '../../domain/types';
import { stableId } from '../../lib/hash';
import { uploadRecordingBlob } from '../../lib/storage';
import { cn } from '../../lib/utils';
import type { STTTranscriptResult } from '../../services/adapters/sttAdapter';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { AudioRecorder, type RecordingCapture } from '../audio/AudioRecorder';
import { ShadowPlayer } from '../audio/ShadowPlayer';
import { CefrBadge } from '../layout/CefrBadge';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { SkillProgressRing } from '../ui/gauges';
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

const STUDIO_SWITCH: ReadonlyArray<{ id: PracticeTab; label: string; icon: typeof Headphones }> = [
  { id: 'listening', label: 'Listening', icon: Headphones },
  { id: 'speaking', label: 'Speaking', icon: Mic },
  { id: 'thinking', label: 'Thinking', icon: Zap },
  { id: 'writing', label: 'Writing', icon: PenLine },
];

interface SpeakingThinkingStudioProps {
  initialMode?: 'speaking' | 'thinking';
}

export function SpeakingThinkingStudio({ initialMode = 'speaking' }: SpeakingThinkingStudioProps) {
  const { runtime, profile, getSkillLevel, refreshSkills, setPracticeTab } = useApp();
  const [mode, setMode] = useState<'speaking' | 'thinking'>(initialMode);
  const prevInitialModeRef = useRef(initialMode);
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
    <p className="text-sm leading-8 flex flex-wrap gap-x-1.5 gap-y-1.5 text-[var(--ink-primary)]">
      {words.map((word, idx) => {
        const prev = idx > 0 ? words[idx - 1] : null;
        const gap = prev ? word.startMs - prev.endMs : 0;
        return (
          <span key={`${word.word}-${idx}`} className="inline-flex items-center gap-1.5">
            {gap >= PAUSE_EVENT_THRESHOLD_MS ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono-metric font-semibold bg-[var(--bg-inset)] text-[var(--ink-secondary)]">
                {(gap / 1000).toFixed(1)}s pause
              </span>
            ) : null}
            <span
              className={
                word.isFiller
                  ? 'px-2 py-0.5 rounded-full font-semibold bg-[var(--status-warning-bg)] text-[var(--on-warning-soft)] border border-[var(--status-warning-border)]'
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

  const handleModeSwitch = (next: 'speaking' | 'thinking') => {
    setMode(next);
    setPracticeTab(next);
    setGradingResult(null);
    setSttResult(null);
  };

  useEffect(() => {
    if (prevInitialModeRef.current !== initialMode) {
      prevInitialModeRef.current = initialMode;
      setMode(initialMode);
      setGradingResult(null);
      setSttResult(null);
      setTtsResult(null);
    }
  }, [initialMode]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Practice studio switcher"
          className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex gap-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)] p-1"
        >
          {STUDIO_SWITCH.map((item) => {
            const Icon = item.icon;
            const active = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (item.id === 'speaking' || item.id === 'thinking') {
                    handleModeSwitch(item.id);
                  } else {
                    setPracticeTab(item.id);
                  }
                }}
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
          Target {currentCefr}
        </Badge>
      </div>

      <header className="space-y-1.5">
        <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
          {mode === 'speaking' ? 'Broadcast REC console' : '20s anti-translation sprint'}
        </p>
        <h1 className="font-display text-[2.15rem] sm:text-[2.6rem] font-semibold tracking-[-0.032em] leading-[1.06]">
          {mode === 'speaking' ? 'Speaking studio' : 'Thinking in English drill'}
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
          {mode === 'speaking'
            ? 'Fillers and pauses are preserved so you can hear and tighten hesitation points without penalizing your accent.'
            : 'Respond before the anti-translation countdown ends. Latency and fillers are tracked without penalizing your accent.'}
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
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <span className="font-mono-metric text-[11px] font-medium text-[var(--on-vermilion-soft)]">
              {mode === 'speaking' ? 'Free speech prompt' : '20s anti-translation sprint'}
            </span>
            <h2 className="font-display text-[1.3rem] sm:text-[1.5rem] font-semibold leading-snug tracking-[-0.02em]">
              &ldquo;{activePrompt}&rdquo;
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
            className="w-full sm:w-auto shrink-0"
          >
            Next prompt
          </Button>
        </CardContent>
      </Card>

      <AudioRecorder
        promptKey={`${mode}-${promptIndex}`}
        maxSeconds={60}
        countdownSeconds={mode === 'thinking' ? 20 : undefined}
        disabled={loading}
        onComplete={(capture) => void processCapture(capture)}
      />

      {runtime.useMocks ? (
        <div className="rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-2">
          <Label
            htmlFor="stt-mock-input"
            className="text-xs font-semibold text-[var(--ink-secondary)]"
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

      {loading ? (
        <Card>
          <CardContent className="p-6 text-sm font-medium text-[var(--ink-secondary)]">
            Transcribing fillers, measuring pauses, and grading accent-neutrally...
          </CardContent>
        </Card>
      ) : null}

      {sttResult && gradingResult ? (
        <section className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="flex flex-col justify-between">
              <CardContent className="p-6 flex flex-col justify-between h-full gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">
                      Annotated transcript
                    </h2>
                    {gradingResult.latencyAssessment ? (
                      <Badge
                        variant={
                          gradingResult.latencyAssessment.band === 'instinctive'
                            ? 'positive'
                            : 'warning'
                        }
                        className="font-mono-metric"
                      >
                        {gradingResult.latencyAssessment.label}
                      </Badge>
                    ) : (
                      <CefrBadge level={gradingResult.rubric.assignedCefr} size="sm" />
                    )}
                  </div>

                  {renderAnnotatedTranscript(sttResult.words)}

                  {gradingResult.latencyAssessment ? (
                    <p className="text-xs font-medium text-[var(--ink-secondary)]">
                      {gradingResult.latencyAssessment.coachingTip}
                    </p>
                  ) : null}
                </div>

                <p className="text-[11px] font-mono-metric font-medium text-[var(--ink-tertiary)] pt-3 border-t border-[var(--border-subtle)] truncate">
                  {sttResult.fillerCount} filler · {sttResult.pauseEvents.length} pause (&gt;={' '}
                  {PAUSE_EVENT_THRESHOLD_MS}ms)
                  {storagePath ? ' · Audio saved' : ''}
                </p>
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between">
              <CardContent className="p-6 flex flex-col justify-between h-full gap-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">
                      Natural native rewrite
                    </h2>
                    {ttsResult ? (
                      <Badge
                        variant={ttsResult.fromCache ? 'positive' : 'secondary'}
                        className="font-mono-metric text-[10px]"
                      >
                        {ttsResult.fromCache ? 'hit:' : 'hash:'}
                        {ttsResult.cacheHash.slice(0, 8)}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="font-display text-[1.2rem] leading-snug text-[var(--ink-primary)]">
                    &ldquo;{gradingResult.nativeRewrite}&rdquo;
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
          </div>

          <Card>
            <CardContent className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">
                    Accent-neutral rubric
                  </h2>
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                    <ShieldCheck
                      size={14}
                      strokeWidth={2}
                      className="text-[var(--vermilion)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{gradingResult.rubric.accentNeutralNote}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <CefrBadge level={gradingResult.rubric.assignedCefr} size="sm" />
                  <span className="font-mono-metric text-2xl font-semibold text-[var(--ink-primary)]">
                    {Math.round(gradingResult.rubric.overallScore)}
                    <span className="text-xs font-medium text-[var(--ink-tertiary)]">/100</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Intelligibility',
                    value: gradingResult.rubric.dimensions.intelligibility,
                    color: 'var(--ink-primary)',
                  },
                  {
                    label: 'Fluency & pacing',
                    value: gradingResult.rubric.dimensions.fluencyAndPacing,
                    color: 'var(--vermilion)',
                  },
                  {
                    label: 'Natural phrasing',
                    value: gradingResult.rubric.dimensions.naturalPhrasing,
                    color: 'var(--vermilion)',
                  },
                  {
                    label: 'Lexical range',
                    value: gradingResult.rubric.dimensions.lexicalGrammarRange,
                    color: 'var(--status-positive)',
                  },
                ].map((dim) => (
                  <div
                    key={dim.label}
                    className="rounded-[18px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-4 flex flex-col items-center text-center gap-2.5"
                  >
                    <SkillProgressRing
                      value={dim.value}
                      size={70}
                      strokeWidth={6}
                      color={dim.color}
                      trackColor="var(--bg-inset)"
                    >
                      <span className="font-mono-metric text-sm font-semibold text-[var(--ink-primary)]">
                        {Math.round(dim.value)}
                      </span>
                    </SkillProgressRing>
                    <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                      {dim.label}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
