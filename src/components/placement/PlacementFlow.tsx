import { CheckCircle2, Headphones, Mic, PenLine, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import { SKILL_LABELS } from '../../domain/cefr';
import type { ListeningClip, PlacementResult, SkillType } from '../../domain/types';
import { stableId } from '../../lib/hash';
import { uploadRecordingBlob } from '../../lib/storage';
import { cn } from '../../lib/utils';
import { useApp } from '../../state/AppContext';
import { AudioRecorder, type RecordingCapture } from '../audio/AudioRecorder';
import { YouTubeClipPlayer } from '../listening/YouTubeClipPlayer';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { SkillProgressRing } from '../ui/gauges';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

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

const STAGE_COLORS: Record<SkillType, string> = {
  listening: 'var(--vermilion)',
  speaking: 'var(--ink-primary)',
  thinking: 'var(--vermilion)',
  writing: 'var(--status-positive)',
};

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
    <div className="space-y-6 max-w-4xl mx-auto">
      <header className="space-y-1.5">
        <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
          Diagnostic baseline · Independent A1–C2
        </p>
        <h1 className="font-display text-[2.15rem] sm:text-[2.6rem] font-semibold tracking-[-0.032em] leading-[1.06]">
          Performance placement diagnostic
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
          Assigns an independent CEFR tier (A1–C2) to each skill. Accents are never penalized.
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

      {stage < 4 ? (
        <ol
          className="grid grid-cols-4 gap-1.5 p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
          aria-label="Placement stages"
        >
          {stageItems.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === stage;
            const done = idx < stage;
            return (
              <li
                key={item.label}
                className={cn(
                  'flex items-center justify-center gap-1.5 min-h-[40px] px-2 rounded-full text-xs font-semibold transition-colors',
                  active
                    ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                    : done
                      ? 'bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)]'
                      : 'text-[var(--ink-secondary)]',
                )}
              >
                <Icon size={14} strokeWidth={2} aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {stage === 0 ? (
        <Card>
          <CardContent className="p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em]">
                1. Listening (subtitles hidden)
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Watch the real human clip slice below with captions locked off, then answer the
                implicit questions.
              </p>
            </div>

            {loadingClip ? (
              <div className="surface-inset p-6 text-sm font-medium text-[var(--ink-secondary)]">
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
              <div className="surface-inset p-5 space-y-3 text-sm">
                <p
                  className={
                    clipError ? 'text-[var(--on-danger-soft)]' : 'text-[var(--ink-secondary)]'
                  }
                >
                  {clipError ??
                    'Could not load a live YouTube clip yet. Check your connection and retry.'}
                </p>
                <Button variant="secondary" onClick={() => setClipRetryTick((prev) => prev + 1)}>
                  Retry loading clip
                </Button>
              </div>
            )}

            {diagnosticQuestions.map((q) => (
              <fieldset key={q.id} className="space-y-2.5">
                <legend className="text-sm font-semibold">{q.prompt}</legend>
                <div className="space-y-2">
                  {q.options.map((option, optIdx) => {
                    const selected = answers[q.id] === optIdx;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={cn(
                          'w-full text-left min-h-[48px] px-4 py-3 rounded-[var(--radius-control)] border text-sm font-medium cursor-pointer transition-colors',
                          selected
                            ? 'bg-[var(--bg-inset)] border-[var(--ink-primary)] text-[var(--ink-primary)] font-semibold'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]',
                        )}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className="space-y-1.5">
              <Label htmlFor="placement-listening-summary" className="font-semibold text-xs">
                Short summary (1–2 sentences)
              </Label>
              <Textarea
                id="placement-listening-summary"
                rows={3}
                value={listeningSummary}
                onChange={(e) => setListeningSummary(e.target.value)}
                placeholder={summaryPromptText}
              />
            </div>

            <div className="flex justify-end">
              <Button size="lg" onClick={() => setStage(1)}>
                Continue to Speaking
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {stage === 1 ? (
        <Card>
          <CardContent className="p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em]">
                  2. Speaking output
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] max-w-[54ch]">
                  Prompt: Describe one technical or personal project you recently finished and the
                  main trade-off you had to make.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSpeakingTypeMode((prev) => !prev)}
                className="shrink-0"
              >
                {speakingTypeMode ? 'Use microphone' : 'Type response instead'}
              </Button>
            </div>

            {!speakingTypeMode ? (
              <AudioRecorder
                promptKey="placement-speaking"
                maxSeconds={45}
                disabled={transcribing}
                onComplete={(capture) => void handleSpeakingCapture(capture)}
              />
            ) : (
              <Textarea
                rows={4}
                value={speakingText}
                onChange={(e) => setSpeakingText(e.target.value)}
                aria-label="Spoken response transcript"
                placeholder="Type how you would say it aloud..."
              />
            )}

            {speakingTelemetry ? (
              <p className="text-xs font-mono-metric font-medium text-[var(--ink-secondary)]">
                Captured: {(speakingTelemetry.durationMs / 1000).toFixed(1)}s · Latency{' '}
                {(speakingTelemetry.responseLatencyMs / 1000).toFixed(2)}s · Fillers{' '}
                {speakingTelemetry.fillerCount} · Pauses (&gt;= {PAUSE_EVENT_THRESHOLD_MS}ms){' '}
                {speakingTelemetry.pauseCount}
              </p>
            ) : null}

            <div className="flex justify-between gap-3">
              <Button variant="secondary" onClick={() => setStage(0)}>
                Back
              </Button>
              <Button size="lg" disabled={transcribing} onClick={handleGoToThinking}>
                Continue to Thinking
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {stage === 2 ? (
        <Card>
          <CardContent className="p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em]">
                  3. Thinking in English (latency check)
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] max-w-[54ch]">
                  React immediately without translating mentally. Start latency is tracked
                  automatically.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setThinkingTypeMode((prev) => !prev)}
                className="shrink-0"
              >
                {thinkingTypeMode ? 'Use microphone' : 'Type response instead'}
              </Button>
            </div>

            {THINKING_PROMPTS.map((prompt, idx) => (
              <div key={prompt} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`thinking-${idx}`} className="font-semibold">
                    {prompt}
                  </Label>
                  {thinkingLatencies[idx] > 0 ? (
                    <span className="text-xs font-mono-metric font-semibold text-[var(--on-vermilion-soft)] shrink-0">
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
                  <Textarea
                    id={`thinking-${idx}`}
                    rows={2}
                    value={thinkingTexts[idx]}
                    onChange={(e) => handleThinkingChange(idx, e.target.value)}
                    placeholder="Start immediately in English..."
                  />
                )}
              </div>
            ))}

            <div className="flex justify-between gap-3">
              <Button variant="secondary" onClick={() => setStage(1)}>
                Back
              </Button>
              <Button size="lg" disabled={transcribing} onClick={() => setStage(3)}>
                Continue to Writing
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {stage === 3 ? (
        <Card>
          <CardContent className="p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em]">
                4. Writing sample
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Write a short message to a manager explaining whether a release date should shift.
              </p>
            </div>
            <Textarea
              rows={5}
              value={writingDraft}
              onChange={(e) => setWritingDraft(e.target.value)}
              aria-label="Placement writing draft"
              placeholder="Example: Whether we ship on Friday depends on fixing the login bug..."
            />
            <div className="flex justify-between gap-3">
              <Button variant="secondary" onClick={() => setStage(2)}>
                Back
              </Button>
              <Button
                variant="vermilion"
                size="lg"
                disabled={grading}
                onClick={() => void handleSubmit()}
              >
                {grading ? 'Grading with EVAL_MODEL...' : 'Grade placement test'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {stage === 4 && result ? (
        <Card>
          <CardContent className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2
                size={24}
                strokeWidth={2}
                className="text-[var(--on-positive-soft)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em]">
                  Initial CEFR levels assigned
                </h2>
                <p className="text-sm text-[var(--ink-secondary)]">{result.data.overallSummary}</p>
                <p className="text-xs font-mono-metric text-[var(--ink-tertiary)]">
                  Model: {result.modelUsed}{' '}
                  {result.usedFallback ? '(fallback)' : '(validated JSON)'}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {(['listening', 'speaking', 'thinking', 'writing'] as SkillType[]).map((skill) => {
                const grade = result.data.skills[skill];
                return (
                  <div
                    key={skill}
                    className="rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-5 flex items-start gap-4"
                  >
                    <SkillProgressRing
                      value={grade.numericScore}
                      size={64}
                      strokeWidth={6}
                      color={STAGE_COLORS[skill]}
                      trackColor="var(--bg-inset)"
                    >
                      <span className="font-mono-metric text-sm font-semibold">
                        {grade.cefrLevel}
                      </span>
                    </SkillProgressRing>
                    <div className="space-y-1.5 min-w-0">
                      <span className="text-base font-bold">{SKILL_LABELS[skill]}</span>
                      <p className="text-xs font-mono-metric font-medium text-[var(--ink-secondary)]">
                        {Math.round(grade.numericScore)}/100 · {Math.round(grade.confidence * 100)}%
                        conf.
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {grade.rationale}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <Button size="lg" onClick={() => setRoute('dashboard')}>
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
