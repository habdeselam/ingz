import { Headphones, Mic, PenLine, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import { computeFluencyMetrics } from '../../domain/fluency';
import type { AttemptGradingResult, FluencyMetrics, WordTimestamp } from '../../domain/types';
import { stableId } from '../../lib/hash';
import { uploadRecordingBlob } from '../../lib/storage';
import { cn } from '../../lib/utils';
import type { STTTranscriptResult } from '../../services/adapters/sttAdapter';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { AudioRecorder, type RecordingCapture } from '../audio/AudioRecorder';
import { ShadowPlayer } from '../audio/ShadowPlayer';
import { TrilingualBurstPanel } from './TrilingualBurstPanel';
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

const COMPRESSION_ROUNDS = [
  { round: 1, seconds: 90, label: 'Round 1 · 90s — Build content & lexical map' },
  { round: 2, seconds: 60, label: 'Round 2 · 60s — Compress pauses' },
  { round: 3, seconds: 45, label: 'Round 3 · 45s — Peak fluency run' },
] as const;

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
  const [speakingFormat, setSpeakingFormat] = useState<'daily' | 'compression_432'>('daily');
  const [thinkingFormat, setThinkingFormat] = useState<'sprint' | 'burst' | 'taboo'>('sprint');
  const [compressionRound, setCompressionRound] = useState<number>(0);
  const [compressionMetrics, setCompressionMetrics] = useState<FluencyMetrics[]>([]);
  const [blindShadow, setBlindShadow] = useState(false);
  const [retryOpen, setRetryOpen] = useState(false);
  const [retryMetrics, setRetryMetrics] = useState<FluencyMetrics | null>(null);
  const [promptIndex, setPromptIndex] = useState(0);
  const [transcriptHint, setTranscriptHint] = useState(
    'Well, um, I think we should do a delay, ... you know, because the release depends of our final QA check.',
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sttResult, setSttResult] = useState<STTTranscriptResult | null>(null);
  const [fluencyMetrics, setFluencyMetrics] = useState<FluencyMetrics | null>(null);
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
        vadPauses: capture.vadPauses,
      });

      const metrics = computeFluencyMetrics({
        transcriptText: stt.transcriptText,
        words: stt.words,
        pauseEvents: stt.pauseEvents,
        durationMs: capture.durationMs,
        fillerCount: stt.fillerCount,
      });

      setStoragePath(uploaded.storagePath);
      setSttResult(stt);
      setFluencyMetrics(metrics);
      setBlindShadow(false);
      setRetryOpen(false);
      setRetryMetrics(null);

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

  const handleCompressionCapture = async (capture: RecordingCapture) => {
    if (!profile) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const attemptId = stableId('c432');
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
        vadPauses: capture.vadPauses,
      });
      // Strictly NO mid-drill correction (Tran & Saito, 2021): record temporal metrics only.
      const roundMetrics = computeFluencyMetrics({
        transcriptText: stt.transcriptText,
        words: stt.words,
        pauseEvents: stt.pauseEvents,
        durationMs: Math.max(
          capture.durationMs,
          COMPRESSION_ROUNDS[compressionRound].seconds * 500,
        ),
        fillerCount: stt.fillerCount,
      });
      setCompressionMetrics((prev) => [...prev.slice(0, compressionRound), roundMetrics]);
      setCompressionRound((prev) => Math.min(3, prev + 1));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record compression round.');
    } finally {
      setLoading(false);
    }
  };

  const handleCorrectiveRetryCapture = async (capture: RecordingCapture) => {
    if (!profile) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const stt = await runtime.stt.transcribe({
        audioBlob: capture.blob,
        rawTranscriptHint: runtime.useMocks ? transcriptHint : undefined,
        durationMs: capture.durationMs,
        vadPauses: capture.vadPauses,
      });
      const metrics = computeFluencyMetrics({
        transcriptText: stt.transcriptText,
        words: stt.words,
        pauseEvents: stt.pauseEvents,
        durationMs: capture.durationMs,
        fillerCount: stt.fillerCount,
      });
      setRetryMetrics(metrics);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to score retry.');
    } finally {
      setLoading(false);
    }
  };

  const renderAnnotatedTranscript = (words: WordTimestamp[]) => (
    <p className="text-sm leading-8 flex flex-wrap gap-x-1.5 gap-y-1.5 text-[var(--ink-primary)]">
      {words.map((word, idx) => {
        const prev = idx > 0 ? words[idx - 1] : null;
        const gap = prev ? word.startMs - prev.endMs : 0;
        const isEndClause = prev ? /[.!?]["')\]]*$/.test(prev.word) : false;
        return (
          <span key={`${word.word}-${idx}`} className="inline-flex items-center gap-1.5">
            {gap >= PAUSE_EVENT_THRESHOLD_MS ? (
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[11px] font-mono-metric font-semibold',
                  isEndClause
                    ? 'bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                    : 'bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)] border border-[var(--status-danger-border)]',
                )}
              >
                {(gap / 1000).toFixed(2)}s {isEndClause ? 'plan pause' : 'mid-clause'}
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
    setFluencyMetrics(null);
    setBlindShadow(false);
    setRetryOpen(false);
    setRetryMetrics(null);
  };

  useEffect(() => {
    if (prevInitialModeRef.current !== initialMode) {
      prevInitialModeRef.current = initialMode;
      setMode(initialMode);
      setGradingResult(null);
      setSttResult(null);
      setTtsResult(null);
      setFluencyMetrics(null);
      setBlindShadow(false);
      setRetryOpen(false);
      setRetryMetrics(null);
    }
  }, [initialMode]);

  const keywordBullets = gradingResult
    ? gradingResult.nativeRewrite
        .split(/\s+/)
        .filter((w) => w.replace(/[^a-z]/gi, '').length >= 5)
        .slice(0, 3)
        .map((w) => w.replace(/[^a-z'-]/gi, ''))
    : [];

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
          {mode === 'speaking'
            ? 'Broadcast REC console · 250ms VAD'
            : '20s anti-translation sprint'}
        </p>
        <h1 className="font-display text-[2.15rem] sm:text-[2.6rem] font-semibold tracking-[-0.032em] leading-[1.06]">
          {mode === 'speaking' ? 'Speaking studio' : 'Thinking in English drill'}
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
          {mode === 'speaking'
            ? 'Mid-clause pauses (>= 250ms) and speech runs are measured accent-neutrally without penalizing natural planning pauses.'
            : 'Respond before the anti-translation countdown ends. Latency and fillers are tracked without penalizing your accent.'}
        </p>
      </header>

      {mode === 'speaking' ? (
        <div
          role="group"
          aria-label="Speaking drill format"
          className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
        >
          <button
            type="button"
            aria-pressed={speakingFormat === 'daily'}
            onClick={() => setSpeakingFormat('daily')}
            className={cn(
              'min-h-[34px] px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors',
              speakingFormat === 'daily'
                ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
            )}
          >
            Daily Speaking
          </button>
          <button
            type="button"
            aria-pressed={speakingFormat === 'compression_432'}
            onClick={() => {
              setSpeakingFormat('compression_432');
              setCompressionRound(0);
              setCompressionMetrics([]);
            }}
            className={cn(
              'min-h-[34px] px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors',
              speakingFormat === 'compression_432'
                ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
            )}
          >
            Micro-4/3/2 (90→60→45s)
          </button>
        </div>
      ) : (
        <div
          role="group"
          aria-label="Thinking drill format"
          className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
        >
          {(
            [
              { id: 'sprint', label: 'Single Sprint' },
              { id: 'burst', label: 'Trilingual Burst (6 items)' },
              { id: 'taboo', label: 'Taboo Bypass' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={thinkingFormat === item.id}
              onClick={() => setThinkingFormat(item.id)}
              className={cn(
                'min-h-[34px] px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors',
                thinkingFormat === item.id
                  ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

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
              {mode === 'speaking'
                ? speakingFormat === 'compression_432'
                  ? 'Micro-4/3/2 uninterrupted compression'
                  : 'Free speech prompt'
                : '20s anti-translation sprint'}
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
              setFluencyMetrics(null);
              setCompressionRound(0);
              setCompressionMetrics([]);
            }}
            className="w-full sm:w-auto shrink-0"
          >
            Next prompt
          </Button>
        </CardContent>
      </Card>

      {mode === 'thinking' && (thinkingFormat === 'burst' || thinkingFormat === 'taboo') ? (
        <TrilingualBurstPanel
          key={thinkingFormat}
          mode={thinkingFormat}
          learnerCefr={currentCefr}
        />
      ) : mode === 'speaking' && speakingFormat === 'compression_432' ? (
        <section className="space-y-4" aria-label="Micro-4/3/2 compression drill">
          <ol className="grid gap-2 sm:grid-cols-3">
            {COMPRESSION_ROUNDS.map((item, idx) => {
              const done = idx < compressionRound;
              const current = idx === compressionRound;
              return (
                <li
                  key={item.round}
                  className={cn(
                    'rounded-[16px] border p-4 text-xs space-y-1',
                    current
                      ? 'bg-[var(--bg-featured)] border-[var(--vermilion-border)] text-[var(--ink-primary)] font-semibold'
                      : done
                        ? 'bg-[var(--status-positive-bg)] border-[var(--status-positive-border)] text-[var(--on-positive-soft)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-tertiary)]',
                  )}
                >
                  <p className="font-mono-metric text-[11px]">{item.seconds}s</p>
                  <p>{item.label}</p>
                </li>
              );
            })}
          </ol>

          {compressionRound < 3 ? (
            <div className="space-y-3">
              <p className="text-xs font-medium text-[var(--ink-secondary)]">
                Zero mid-drill corrections — repeat the same message faster and tighter across all
                three rounds.
              </p>
              <AudioRecorder
                key={`c432-${promptIndex}-${compressionRound}`}
                promptKey={`c432-${promptIndex}-${compressionRound}`}
                maxSeconds={COMPRESSION_ROUNDS[compressionRound].seconds}
                countdownSeconds={COMPRESSION_ROUNDS[compressionRound].seconds}
                disabled={loading}
                onComplete={(capture) => void handleCompressionCapture(capture)}
              />
            </div>
          ) : (
            <Card className="border-[var(--status-positive-border)]">
              <CardContent className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-semibold">
                    Compression delta · Round 1 vs Round 3
                  </h3>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setCompressionRound(0);
                      setCompressionMetrics([]);
                    }}
                  >
                    <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
                    <span>Run again</span>
                  </Button>
                </div>
                {compressionMetrics[0] && compressionMetrics[2] ? (
                  <div className="grid grid-cols-3 gap-3 font-mono-metric">
                    <div className="surface-inset p-4 space-y-1">
                      <p className="text-[10px] text-[var(--ink-tertiary)]">Speech rate (SPM)</p>
                      <p className="text-lg font-semibold">
                        {compressionMetrics[0].speechRateSpm} →{' '}
                        {compressionMetrics[2].speechRateSpm}
                      </p>
                    </div>
                    <div className="surface-inset p-4 space-y-1">
                      <p className="text-[10px] text-[var(--ink-tertiary)]">Mean run (MLR)</p>
                      <p className="text-lg font-semibold">
                        {compressionMetrics[0].meanLengthOfRun} →{' '}
                        {compressionMetrics[2].meanLengthOfRun}
                      </p>
                    </div>
                    <div className="surface-inset p-4 space-y-1">
                      <p className="text-[10px] text-[var(--ink-tertiary)]">Mid-clause pauses</p>
                      <p className="text-lg font-semibold">
                        {compressionMetrics[0].midClausePauseCount} →{' '}
                        {compressionMetrics[2].midClausePauseCount}
                      </p>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}
        </section>
      ) : (
        <AudioRecorder
          promptKey={`${mode}-${promptIndex}`}
          maxSeconds={60}
          countdownSeconds={mode === 'thinking' ? 20 : undefined}
          disabled={loading}
          onComplete={(capture) => void processCapture(capture)}
        />
      )}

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
            Transcribing fillers, measuring 250ms pauses, and grading accent-neutrally...
          </CardContent>
        </Card>
      ) : null}

      {sttResult && gradingResult && speakingFormat === 'daily' ? (
        <section className="space-y-6">
          {fluencyMetrics ? (
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-metric"
              aria-label="Temporal fluency metrics"
            >
              <div className="surface-inset p-3.5 space-y-0.5">
                <p className="text-[10px] text-[var(--ink-tertiary)]">Speech rate</p>
                <p className="text-base font-semibold">{fluencyMetrics.speechRateSpm} syl/m</p>
              </div>
              <div className="surface-inset p-3.5 space-y-0.5">
                <p className="text-[10px] text-[var(--ink-tertiary)]">Mean run (MLR)</p>
                <p className="text-base font-semibold">{fluencyMetrics.meanLengthOfRun} syl</p>
              </div>
              <div className="surface-inset p-3.5 space-y-0.5">
                <p className="text-[10px] text-[var(--ink-tertiary)]">Phonation ratio</p>
                <p className="text-base font-semibold">
                  {Math.round(fluencyMetrics.phonationTimeRatio * 100)}%
                </p>
              </div>
              <div className="surface-inset p-3.5 space-y-0.5">
                <p className="text-[10px] text-[var(--ink-tertiary)]">Pauses (mid / end)</p>
                <p className="text-base font-semibold">
                  {fluencyMetrics.midClausePauseCount} / {fluencyMetrics.endClausePauseCount}
                </p>
              </div>
            </div>
          ) : null}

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
                  {blindShadow ? (
                    <div className="surface-inset p-4 text-xs font-medium text-[var(--ink-secondary)]">
                      Text hidden for Stage 2 Blind Prosodic Shadow. Mirror stress, linking, and
                      thought-group rhythm by ear.
                    </div>
                  ) : (
                    <p className="font-display text-[1.2rem] leading-snug text-[var(--ink-primary)]">
                      &ldquo;{gradingResult.nativeRewrite}&rdquo;
                    </p>
                  )}
                </div>

                <ShadowPlayer
                  text={gradingResult.nativeRewrite}
                  synthesis={ttsResult}
                  onBlindModeChange={setBlindShadow}
                  onRequestSynthesize={(voiceId) =>
                    runtime.grading.synthesizeRewrite(gradingResult.nativeRewrite, voiceId)
                  }
                />
              </CardContent>
            </Card>
          </div>

          {mode === 'speaking' ? (
            <Card className="border-[var(--vermilion-border)]">
              <CardContent className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="font-display text-xl font-semibold">
                      45s Unscripted Corrective Retry
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Rewrite hidden — speak from 3 keyword cues to turn noticing into fluent
                      speech.
                    </p>
                  </div>
                  <Button
                    variant={retryOpen ? 'secondary' : 'vermilion'}
                    size="sm"
                    onClick={() => {
                      setRetryOpen((prev) => !prev);
                      setRetryMetrics(null);
                    }}
                  >
                    {retryOpen ? 'Close retry' : 'Start 45s retry'}
                  </Button>
                </div>

                {retryOpen ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {keywordBullets.map((word) => (
                        <Badge key={word} variant="outline" className="font-mono-metric">
                          {word}
                        </Badge>
                      ))}
                    </div>
                    <AudioRecorder
                      promptKey={`retry-${promptIndex}-${sttResult.transcriptText.length}`}
                      maxSeconds={45}
                      countdownSeconds={45}
                      compact
                      onComplete={(capture) => void handleCorrectiveRetryCapture(capture)}
                    />
                    {retryMetrics && fluencyMetrics ? (
                      <p className="text-xs font-mono-metric font-semibold text-[var(--on-positive-soft)]">
                        Retry captured · Mid-clause pauses: {fluencyMetrics.midClausePauseCount} →{' '}
                        {retryMetrics.midClausePauseCount} · MLR: {fluencyMetrics.meanLengthOfRun} →{' '}
                        {retryMetrics.meanLengthOfRun}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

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
