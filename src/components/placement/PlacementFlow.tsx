import { CheckCircle2, Headphones, Mic, PenLine, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import { SKILL_LABELS } from '../../domain/cefr';
import type { ListeningClip, PlacementResult, SkillType } from '../../domain/types';
import { stableId } from '../../lib/hash';
import { uploadRecordingBlob } from '../../lib/storage';
import { useApp } from '../../state/AppContext';
import { AudioRecorder, type RecordingCapture } from '../audio/AudioRecorder';
import { CefrBadge } from '../layout/CefrBadge';
import { YouTubeClipPlayer } from '../listening/YouTubeClipPlayer';

interface DiagnosticQuestion {
  id: string;
  prompt: string;
  options: readonly string[];
  correctIndex: number;
}

const DEFAULT_SUMMARY_PROMPT =
  'Summarize what the speaker implies about trade-offs and long-term outcomes.';

const LISTENING_DIAGNOSTIC_QUESTIONS: readonly DiagnosticQuestion[] = [
  {
    id: 'pq1',
    prompt: 'Why did the speaker hesitate to celebrate an early surface-level win?',
    options: [
      'Short-term vanity metrics often mask real downstream friction.',
      'The speaker believes teams should ignore all feedback.',
      'No real users ever tried the product.',
    ],
    correctIndex: 0,
  },
  {
    id: 'pq2',
    prompt: 'What trade-off does the speaker imply matters most?',
    options: [
      'Shipping fewer, clearer outcomes that genuinely hold up.',
      'Moving fast without checking side effects.',
      'Adding extra features before testing any hypothesis.',
    ],
    correctIndex: 0,
  },
];

const THINKING_PROMPTS = [
  'A teammate misses a deadline right before a client call. What do you say first?',
  'Explain why you prefer working early in the morning or late at night.',
];

type PlacementStage = 0 | 1 | 2 | 3 | 4;

interface SpeakingTelemetryState {
  durationMs: number;
  responseLatencyMs: number;
  fillerCount: number;
  pauseCount: number;
}

export function PlacementFlow() {
  const { runtime, profile, refreshSkills, setRoute, isOfflineMode } = useApp();
  const [stage, setStage] = useState<PlacementStage>(0);
  const [clip, setClip] = useState<ListeningClip | null>(null);
  const [diagnosticQuestions, setDiagnosticQuestions] = useState<readonly DiagnosticQuestion[]>(
    LISTENING_DIAGNOSTIC_QUESTIONS,
  );
  const [summaryPromptText, setSummaryPromptText] = useState(DEFAULT_SUMMARY_PROMPT);
  const [loadingClip, setLoadingClip] = useState(true);
  const [clipError, setClipError] = useState<string | null>(null);
  const [clipRetryTick, setClipRetryTick] = useState(0);

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [listeningSummary, setListeningSummary] = useState('');

  const [speakingTypeMode, setSpeakingTypeMode] = useState(false);
  const [speakingText, setSpeakingText] = useState('');
  const [speakingTelemetry, setSpeakingTelemetry] = useState<SpeakingTelemetryState | null>(null);
  const [transcribing, setTranscribing] = useState(false);

  const [thinkingTypeMode, setThinkingTypeMode] = useState(false);
  const [thinkingTexts, setThinkingTexts] = useState<string[]>(['', '']);
  const [thinkingLatencies, setThinkingLatencies] = useState<number[]>([0, 0]);
  const thinkingStartRef = useRef<number[]>([0, 0]);

  const [writingDraft, setWritingDraft] = useState('');
  const [grading, setGrading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    data: PlacementResult;
    modelUsed: string;
    usedFallback: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadDiagnosticClip() {
      setLoadingClip(true);
      setClipError(null);
      try {
        let chosen: ListeningClip | null = null;
        if (!runtime.useMocks && profile) {
          const unseen = await runtime.repository.getUnseenListeningClips(
            profile.id,
            'B2',
            profile.interests,
            1,
          );
          if (unseen[0]) {
            chosen = unseen[0];
            const qRes = await runtime.youtube.generateQuestions(chosen, 'B2');
            if (active && qRes.data.questions.length > 0) {
              setDiagnosticQuestions(qRes.data.questions);
              setSummaryPromptText(qRes.data.summaryPrompt);
            }
          } else {
            const ingested = await runtime.youtube.ingestLiveClip({
              interest: profile.interests[0],
              targetCefr: 'B2',
            });
            chosen = ingested.clip;
            if (active && ingested.questionSet.questions.length > 0) {
              setDiagnosticQuestions(ingested.questionSet.questions);
              setSummaryPromptText(ingested.questionSet.summaryPrompt);
            }
          }
        }
        if (!chosen && runtime.useMocks) {
          const candidates = await runtime.youtube.fetchCandidateVideos(
            'B2',
            profile?.interests ?? ['technology', 'career'],
          );
          if (candidates[0]) {
            chosen = await runtime.youtube.buildClipFromCandidate(candidates[0], 0);
          }
        }
        if (active) setClip(chosen);
      } catch (err) {
        if (active) {
          setClipError(
            err instanceof Error ? err.message : 'Unable to load a live YouTube clip right now.',
          );
        }
      } finally {
        if (active) setLoadingClip(false);
      }
    }
    void loadDiagnosticClip();
    return () => {
      active = false;
    };
  }, [clipRetryTick, profile, runtime]);

  const handleSpeakingCapture = async (capture: RecordingCapture) => {
    if (!profile) return;
    setErrorMsg(null);
    setTranscribing(true);
    try {
      const attemptId = stableId('pl_spk');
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
        rawTranscriptHint: runtime.useMocks
          ? speakingText.trim() ||
            'Recently I finished a small web tool, um, and the main trade-off was cutting extra features so we could ship on time.'
          : undefined,
        durationMs: capture.durationMs,
      });

      setSpeakingText(stt.transcriptText);
      setSpeakingTelemetry({
        durationMs: capture.durationMs,
        responseLatencyMs: capture.responseLatencyMs,
        fillerCount: stt.fillerCount,
        pauseCount: stt.pauseEvents.length,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to transcribe speaking sample.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleThinkingCapture = async (idx: number, capture: RecordingCapture) => {
    if (!profile) return;
    setErrorMsg(null);
    setTranscribing(true);
    try {
      const attemptId = stableId('pl_thk');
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
        rawTranscriptHint: runtime.useMocks
          ? thinkingTexts[idx].trim() ||
            'Let us flag the slip to the client early and share a clear revised milestone.'
          : undefined,
        durationMs: capture.durationMs,
      });
      setThinkingTexts((prev) => {
        const next = [...prev];
        next[idx] = stt.transcriptText;
        return next;
      });
      setThinkingLatencies((prev) => {
        const next = [...prev];
        next[idx] = capture.responseLatencyMs;
        return next;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to transcribe thinking sample.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleGoToThinking = () => {
    const now = performance.now();
    thinkingStartRef.current = [now, now];
    setStage(2);
  };

  const handleThinkingChange = (idx: number, value: string) => {
    setThinkingTexts((prev) => {
      const next = [...prev];
      if (prev[idx].length === 0 && value.length > 0 && thinkingLatencies[idx] === 0) {
        const latency = Math.max(
          150,
          Math.round(performance.now() - thinkingStartRef.current[idx]),
        );
        setThinkingLatencies((lat) => {
          const copy = [...lat];
          copy[idx] = latency;
          return copy;
        });
      }
      next[idx] = value;
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!profile) return;
    setErrorMsg(null);
    setGrading(true);
    try {
      const correctCount = diagnosticQuestions.filter(
        (q) => answers[q.id] === q.correctIndex,
      ).length;

      const graded = await runtime.grading.gradePlacement({
        userId: profile.id,
        listeningCorrectCount: correctCount,
        listeningTotalQuestions: diagnosticQuestions.length,
        listeningSummaryText: listeningSummary,
        speakingTranscript: speakingText,
        speakingTelemetry: speakingTelemetry ?? undefined,
        thinkingAnswers: THINKING_PROMPTS.map((prompt, idx) => ({
          prompt,
          text: thinkingTexts[idx],
          latencyMs: thinkingLatencies[idx] || 2600,
        })),
        writingDraft,
      });

      setResult({
        data: graded.result,
        modelUsed: graded.modelUsed,
        usedFallback: graded.usedFallback,
      });
      await refreshSkills();
      setStage(4);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to grade placement right now. Retry shortly.',
      );
    } finally {
      setGrading(false);
    }
  };

  const stageItems = [
    { label: 'Listening', icon: Headphones },
    { label: 'Speaking', icon: Mic },
    { label: 'Thinking', icon: Zap },
    { label: 'Writing', icon: PenLine },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="space-y-2">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">
          Performance placement diagnostic
        </h1>
        <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
          Assigns an independent CEFR tier (A1–C2) to each skill. Accents are never penalized.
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

      {stage < 4 ? (
        <ol className="grid grid-cols-4 gap-2" aria-label="Placement stages">
          {stageItems.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === stage;
            const done = idx < stage;
            return (
              <li
                key={item.label}
                className="flex items-center justify-center gap-1.5 min-h-[40px] px-2 rounded-lg text-xs font-medium"
                style={{
                  backgroundColor: active
                    ? 'var(--accent-soft)'
                    : done
                      ? 'var(--status-positive-bg)'
                      : 'var(--bg-inset)',
                  color: active
                    ? 'var(--accent)'
                    : done
                      ? 'var(--status-positive)'
                      : 'var(--ink-secondary)',
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--border-hairline)'}`,
                }}
              >
                <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {stage === 0 ? (
        <section className="surface-card p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold">1. Listening (subtitles hidden)</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
              Watch the real human clip slice below with captions locked off, then answer the
              implicit questions.
            </p>
          </div>

          {loadingClip ? (
            <div className="surface-inset p-6 text-sm" style={{ color: 'var(--ink-secondary)' }}>
              Fetching a real 45–90s YouTube clip and verifying captions remain hidden...
            </div>
          ) : clip ? (
            <YouTubeClipPlayer
              videoId={clip.youtubeVideoId}
              title={clip.title}
              startSec={clip.startSec}
              endSec={clip.endSec}
              speakerLabel={clip.speakerLabel}
              accentRegion={clip.accentRegion}
              offlineMode={isOfflineMode}
            />
          ) : (
            <div className="surface-inset p-4 space-y-3 text-sm">
              <p style={{ color: clipError ? 'var(--status-danger)' : 'var(--ink-secondary)' }}>
                {clipError ??
                  'Could not load a live YouTube clip yet. Check your connection and retry.'}
              </p>
              <button
                type="button"
                onClick={() => setClipRetryTick((prev) => prev + 1)}
                className="btn-secondary"
              >
                Retry loading clip
              </button>
            </div>
          )}

          {diagnosticQuestions.map((q) => (
            <fieldset key={q.id} className="space-y-2">
              <legend className="text-sm font-medium">{q.prompt}</legend>
              <div className="space-y-2">
                {q.options.map((option, optIdx) => {
                  const selected = answers[q.id] === optIdx;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                      className="w-full text-left min-h-[44px] px-3.5 py-2 rounded-lg text-sm cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-inset)',
                        border: `1px solid ${selected ? 'var(--accent)' : 'var(--border-hairline)'}`,
                        color: 'var(--ink-primary)',
                      }}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <div>
            <label htmlFor="placement-listening-summary" className="block text-sm font-medium mb-1">
              Short summary (1–2 sentences)
            </label>
            <textarea
              id="placement-listening-summary"
              rows={3}
              value={listeningSummary}
              onChange={(e) => setListeningSummary(e.target.value)}
              placeholder={summaryPromptText}
              className="w-full p-3 rounded-lg text-sm"
              style={{
                backgroundColor: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={() => setStage(1)} className="btn-primary">
              Continue to Speaking
            </button>
          </div>
        </section>
      ) : null}

      {stage === 1 ? (
        <section className="surface-card p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">2. Speaking output</h2>
              <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
                Prompt: Describe one technical or personal project you recently finished and the
                main trade-off you had to make.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSpeakingTypeMode((prev) => !prev)}
              className="btn-secondary shrink-0"
            >
              {speakingTypeMode ? 'Use microphone' : 'Type response instead'}
            </button>
          </div>

          {!speakingTypeMode ? (
            <AudioRecorder
              promptKey="placement-speaking"
              maxSeconds={45}
              disabled={transcribing}
              onComplete={(capture) => void handleSpeakingCapture(capture)}
            />
          ) : (
            <textarea
              rows={4}
              value={speakingText}
              onChange={(e) => setSpeakingText(e.target.value)}
              aria-label="Spoken response transcript"
              placeholder="Type how you would say it aloud..."
              className="w-full p-3 rounded-lg text-sm"
              style={{
                backgroundColor: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
          )}

          {speakingTelemetry ? (
            <p className="text-xs font-mono-metric" style={{ color: 'var(--ink-secondary)' }}>
              Captured: {(speakingTelemetry.durationMs / 1000).toFixed(1)}s · Latency{' '}
              {(speakingTelemetry.responseLatencyMs / 1000).toFixed(2)}s · Fillers{' '}
              {speakingTelemetry.fillerCount} · Pauses (&gt;= {PAUSE_EVENT_THRESHOLD_MS}ms){' '}
              {speakingTelemetry.pauseCount}
            </p>
          ) : null}

          <div className="flex justify-between">
            <button type="button" onClick={() => setStage(0)} className="btn-secondary">
              Back
            </button>
            <button
              type="button"
              disabled={transcribing}
              onClick={handleGoToThinking}
              className="btn-primary"
            >
              Continue to Thinking
            </button>
          </div>
        </section>
      ) : null}

      {stage === 2 ? (
        <section className="surface-card p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">3. Thinking in English (latency check)</h2>
              <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
                React immediately without translating mentally. Start latency is tracked
                automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setThinkingTypeMode((prev) => !prev)}
              className="btn-secondary shrink-0"
            >
              {thinkingTypeMode ? 'Use microphone' : 'Type response instead'}
            </button>
          </div>
          {THINKING_PROMPTS.map((prompt, idx) => (
            <div key={prompt} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`thinking-${idx}`} className="text-sm font-medium">
                  {prompt}
                </label>
                {thinkingLatencies[idx] > 0 ? (
                  <span className="text-xs font-mono-metric" style={{ color: 'var(--accent)' }}>
                    {(thinkingLatencies[idx] / 1000).toFixed(1)}s start
                  </span>
                ) : null}
              </div>
              {!thinkingTypeMode ? (
                <AudioRecorder
                  promptKey={`placement-thinking-${idx}`}
                  countdownSeconds={20}
                  disabled={transcribing}
                  onComplete={(capture) => void handleThinkingCapture(idx, capture)}
                />
              ) : (
                <textarea
                  id={`thinking-${idx}`}
                  rows={2}
                  value={thinkingTexts[idx]}
                  onChange={(e) => handleThinkingChange(idx, e.target.value)}
                  placeholder="Start immediately in English..."
                  className="w-full p-3 rounded-lg text-sm"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                />
              )}
            </div>
          ))}
          <div className="flex justify-between">
            <button type="button" onClick={() => setStage(1)} className="btn-secondary">
              Back
            </button>
            <button
              type="button"
              disabled={transcribing}
              onClick={() => setStage(3)}
              className="btn-primary"
            >
              Continue to Writing
            </button>
          </div>
        </section>
      ) : null}

      {stage === 3 ? (
        <section className="surface-card p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold">4. Writing sample</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
              Write a short message to a manager explaining whether a release date should shift.
            </p>
          </div>
          <textarea
            rows={5}
            value={writingDraft}
            onChange={(e) => setWritingDraft(e.target.value)}
            aria-label="Placement writing draft"
            placeholder="Example: Whether we ship on Friday depends on fixing the login bug..."
            className="w-full p-3 rounded-lg text-sm"
            style={{
              backgroundColor: 'var(--bg-inset)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          />
          <div className="flex justify-between">
            <button type="button" onClick={() => setStage(2)} className="btn-secondary">
              Back
            </button>
            <button
              type="button"
              disabled={grading}
              onClick={() => void handleSubmit()}
              className="btn-primary"
            >
              {grading ? 'Grading with EVAL_MODEL...' : 'Grade placement test'}
            </button>
          </div>
        </section>
      ) : null}

      {stage === 4 && result ? (
        <section className="surface-card p-6 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2
              size={22}
              strokeWidth={1.75}
              style={{ color: 'var(--status-positive)' }}
              aria-hidden="true"
            />
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Initial CEFR levels assigned</h2>
              <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
                {result.data.overallSummary}
              </p>
              <p
                className="text-xs font-mono-metric mt-1"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Model: {result.modelUsed} {result.usedFallback ? '(fallback)' : '(validated JSON)'}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(['listening', 'speaking', 'thinking', 'writing'] as SkillType[]).map((skill) => {
              const grade = result.data.skills[skill];
              return (
                <div key={skill} className="surface-inset p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{SKILL_LABELS[skill]}</span>
                    <CefrBadge level={grade.cefrLevel} size="sm" />
                  </div>
                  <p className="text-xs font-mono-metric" style={{ color: 'var(--ink-secondary)' }}>
                    Score {Math.round(grade.numericScore)}/100 · Confidence{' '}
                    {Math.round(grade.confidence * 100)}%
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    {grade.rationale}
                  </p>
                </div>
              );
            })}
          </div>

          <button type="button" onClick={() => setRoute('dashboard')} className="btn-primary">
            Go to Dashboard
          </button>
        </section>
      ) : null}
    </div>
  );
}
