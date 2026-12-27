import { Mic, ShieldCheck, Zap } from 'lucide-react';
import { useState } from 'react';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import type { AttemptGradingResult, WordTimestamp } from '../../domain/types';
import { stableId } from '../../lib/hash';
import { uploadRecordingBlob } from '../../lib/storage';
import type { STTTranscriptResult } from '../../services/adapters/sttAdapter';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
import { useApp } from '../../state/AppContext';
import { AudioRecorder, type RecordingCapture } from '../audio/AudioRecorder';
import { ShadowPlayer } from '../audio/ShadowPlayer';
import { CefrBadge } from '../layout/CefrBadge';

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

  const renderAnnotatedTranscript = (words: WordTimestamp[]) => {
    return (
      <p className="text-sm leading-7 flex flex-wrap gap-x-1.5 gap-y-1">
        {words.map((word, idx) => {
          const prev = idx > 0 ? words[idx - 1] : null;
          const gap = prev ? word.startMs - prev.endMs : 0;
          return (
            <span key={`${word.word}-${idx}`} className="inline-flex items-center gap-1.5">
              {gap >= PAUSE_EVENT_THRESHOLD_MS ? (
                <span
                  className="px-1.5 py-0.5 rounded text-[11px] font-mono-metric"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {(gap / 1000).toFixed(1)}s pause
                </span>
              ) : null}
              <span
                className={word.isFiller ? 'px-1.5 py-0.5 rounded font-medium' : ''}
                style={
                  word.isFiller
                    ? {
                        backgroundColor: 'var(--status-warning-bg)',
                        color: 'var(--status-warning)',
                      }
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
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === 'speaking' ? 'Speaking studio' : 'Thinking in English drill'}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
            {mode === 'speaking'
              ? 'Fillers and pauses are preserved so you can hear and tighten real hesitation points.'
              : 'Short countdown forces immediate English reflexes with zero mental L1 translation.'}
          </p>
        </div>

        <div className="inline-flex rounded-lg p-1" style={{ backgroundColor: 'var(--bg-inset)' }}>
          <button
            type="button"
            aria-pressed={mode === 'speaking'}
            onClick={() => {
              setMode('speaking');
              setGradingResult(null);
              setSttResult(null);
            }}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-md text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: mode === 'speaking' ? 'var(--bg-surface)' : 'transparent',
              color: mode === 'speaking' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
              border:
                mode === 'speaking' ? '1px solid var(--border-hairline)' : '1px solid transparent',
            }}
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
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-md text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: mode === 'thinking' ? 'var(--bg-surface)' : 'transparent',
              color: mode === 'thinking' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
              border:
                mode === 'thinking' ? '1px solid var(--border-hairline)' : '1px solid transparent',
            }}
          >
            <Zap size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Thinking</span>
          </button>
        </div>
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

      <section className="surface-card p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-mono-metric" style={{ color: 'var(--ink-secondary)' }}>
              Target level {currentCefr}
            </p>
            <h2 className="text-lg font-semibold mt-1 leading-snug">{activePrompt}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setPromptIndex((prev) => prev + 1);
              setGradingResult(null);
              setSttResult(null);
              setTtsResult(null);
            }}
            className="btn-secondary shrink-0"
          >
            Next prompt
          </button>
        </div>

        <AudioRecorder
          promptKey={`${mode}-${promptIndex}`}
          maxSeconds={60}
          countdownSeconds={mode === 'thinking' ? 20 : undefined}
          disabled={loading}
          onComplete={(capture) => void processCapture(capture)}
        />

        {runtime.useMocks ? (
          <div>
            <label
              htmlFor="stt-mock-input"
              className="block text-xs font-medium mb-1"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Offline STT transcript sample (preserves fillers &amp; <code>...</code> pauses)
            </label>
            <textarea
              id="stt-mock-input"
              rows={2}
              value={transcriptHint}
              onChange={(e) => setTranscriptHint(e.target.value)}
              className="w-full p-3 rounded-lg text-sm"
              style={{
                backgroundColor: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
          </div>
        ) : null}
      </section>

      {loading ? (
        <div className="surface-card p-6 text-sm" style={{ color: 'var(--ink-secondary)' }}>
          Transcribing fillers, measuring pauses, and grading accent-neutrally...
        </div>
      ) : null}

      {sttResult && gradingResult ? (
        <section className="space-y-4">
          <article className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Annotated transcript</h2>
                <p
                  className="text-xs font-mono-metric mt-0.5"
                  style={{ color: 'var(--ink-secondary)' }}
                >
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
                className="p-3 rounded-lg text-sm"
                style={{
                  backgroundColor:
                    gradingResult.latencyAssessment.band === 'instinctive'
                      ? 'var(--status-positive-bg)'
                      : 'var(--status-warning-bg)',
                  color:
                    gradingResult.latencyAssessment.band === 'instinctive'
                      ? 'var(--status-positive)'
                      : 'var(--status-warning)',
                }}
              >
                <p className="font-medium font-mono-metric text-xs">
                  {gradingResult.latencyAssessment.label}
                </p>
                <p className="text-xs mt-0.5">{gradingResult.latencyAssessment.coachingTip}</p>
              </div>
            ) : null}
          </article>

          <article className="surface-card p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold">Natural native rewrite</h2>
              <p className="text-sm leading-relaxed mt-1">{gradingResult.nativeRewrite}</p>
            </div>

            <ShadowPlayer
              text={gradingResult.nativeRewrite}
              synthesis={ttsResult}
              onRequestSynthesize={() =>
                runtime.grading.synthesizeRewrite(gradingResult.nativeRewrite)
              }
            />
          </article>

          <article className="surface-card p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold">Accent-neutral rubric</h2>
              <span className="font-mono-metric text-sm font-semibold">
                {Math.round(gradingResult.rubric.overallScore)}/100
              </span>
            </div>
            <p
              className="flex items-center gap-2 text-xs"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <ShieldCheck
                size={14}
                strokeWidth={1.75}
                style={{ color: 'var(--accent)' }}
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
                <div key={dim.label} className="surface-inset p-3">
                  <dt className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    {dim.label}
                  </dt>
                  <dd className="font-mono-metric font-semibold mt-1">{Math.round(dim.value)}</dd>
                </div>
              ))}
            </dl>
          </article>
        </section>
      ) : null}
    </div>
  );
}
