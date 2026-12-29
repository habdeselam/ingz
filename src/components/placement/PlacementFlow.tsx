import {
  Check,
  CheckCircle2,
  Headphones,
  Mic,
  PenLine,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PAUSE_EVENT_THRESHOLD_MS } from '../../domain/audio';
import { SKILL_LABELS } from '../../domain/cefr';
import type {
  CatalogListeningVideo,
  ListeningClip,
  PlacementResult,
  SkillType,
} from '../../domain/types';
import { stableId } from '../../lib/hash';
import {
  buildPlacementStepPath,
  parsePlacementStep,
  type PlacementStepIndex,
} from '../../lib/routing';
import { uploadRecordingBlob } from '../../lib/storage';
import { cn } from '../../lib/utils';
import { useApp } from '../../state/AppContext';
import { AudioRecorder, type RecordingCapture } from '../audio/AudioRecorder';
import { YouTubeClipPlayer } from '../listening/YouTubeClipPlayer';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { FluencyArcGauge, SkillProgressRing } from '../ui/gauges';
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
  const { runtime, profile, refreshSkills, route, setRoute, isOfflineMode } = useApp();
  const [stage, setStage] = useState<PlacementStage>(0);
  const stageHistoryDepthRef = useRef(0);
  const [clip, setClip] = useState<ListeningClip | null>(null);
  const [videoPreview, setVideoPreview] = useState<CatalogListeningVideo | null>(null);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [diagnosticQuestions, setDiagnosticQuestions] = useState<readonly DiagnosticQuestion[]>(
    LISTENING_DIAGNOSTIC_QUESTIONS,
  );
  const [summaryPromptText, setSummaryPromptText] = useState(DEFAULT_SUMMARY_PROMPT);
  const [loadingClip, setLoadingClip] = useState(true);
  const [clipError, setClipError] = useState<string | null>(null);
  const [clipRetryTick, setClipRetryTick] = useState(0);
  const excludedVideoIdsRef = useRef<string[]>([]);
  const autoSkipCountRef = useRef(0);

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [listeningSummary, setListeningSummary] = useState('');
  const [listeningSummaryMode, setListeningSummaryMode] = useState<'written' | 'voice'>('written');
  const [listeningSummaryError, setListeningSummaryError] = useState<string | null>(null);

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
  const resultRef = useRef(result);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  useEffect(() => {
    if (
      route === 'placement' &&
      typeof window !== 'undefined' &&
      window.location.pathname === '/placement' &&
      window.location.search
    ) {
      window.history.replaceState({ route: 'placement', placementStage: 0 }, '', '/placement');
    }
    // Reset only on initial mount so step pushes during the flow are preserved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (route !== 'placement' || typeof window === 'undefined') return;
    const handlePopState = (event: PopStateEvent) => {
      if (window.location.pathname !== '/placement') return;
      const stateStage =
        event.state &&
        typeof event.state === 'object' &&
        'placementStage' in event.state &&
        typeof (event.state as { placementStage?: unknown }).placementStage === 'number'
          ? (event.state as { placementStage: number }).placementStage
          : null;
      let nextStage: PlacementStepIndex =
        stateStage !== null && stateStage >= 0 && stateStage <= 4
          ? (stateStage as PlacementStepIndex)
          : parsePlacementStep(window.location.search);
      if (nextStage === 4 && !resultRef.current) {
        nextStage = 0;
      }
      stageHistoryDepthRef.current = nextStage <= 3 ? nextStage : 0;
      if (
        nextStage === 2 &&
        thinkingStartRef.current[0] === 0 &&
        thinkingStartRef.current[1] === 0
      ) {
        const now = performance.now();
        thinkingStartRef.current = [now, now];
      }
      setStage(nextStage);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [route]);

  const advanceStage = (next: 1 | 2 | 3) => {
    if (next === 2) {
      const now = performance.now();
      thinkingStartRef.current = [now, now];
    }
    setStage(next);
    if (route === 'placement' && typeof window !== 'undefined') {
      stageHistoryDepthRef.current += 1;
      window.history.pushState(
        { route: 'placement', placementStage: next },
        '',
        buildPlacementStepPath(next),
      );
    }
  };

  const goBackStage = (prev: 0 | 1 | 2) => {
    if (
      route === 'placement' &&
      stageHistoryDepthRef.current > 0 &&
      typeof window !== 'undefined'
    ) {
      window.history.back();
      return;
    }
    setStage(prev);
    if (route === 'placement' && typeof window !== 'undefined') {
      window.history.replaceState(
        { route: 'placement', placementStage: prev },
        '',
        buildPlacementStepPath(prev),
      );
    }
  };

  const profileId = profile?.id ?? null;
  const interestsKey = (profile?.interests ?? []).join(',');
  const primaryInterest = profile?.interests[0];

  useEffect(() => {
    let active = true;
    const activeInterests = interestsKey ? interestsKey.split(',') : [];
    async function loadDiagnosticClip() {
      setLoadingClip(true);
      setLoadingQuestions(false);
      setClipError(null);
      setVideoPreview(null);
      try {
        let chosen: ListeningClip | null = null;
        if (!runtime.useMocks && profileId) {
          const unseen = await runtime.repository.getUnseenListeningClips(
            profileId,
            'B2',
            activeInterests,
            5,
          );
          const excludedSet = new Set(excludedVideoIdsRef.current);
          const availableUnseen = unseen.find(
            (item) => item.verifiedCefr === 'B2' && !excludedSet.has(item.youtubeVideoId),
          );
          if (availableUnseen) {
            chosen = availableUnseen;
            if (active) {
              setClip(chosen);
              setLoadingClip(false);
              setLoadingQuestions(true);
            }
            const qRes = await runtime.youtube.generateQuestions(chosen, 'B2');
            if (active && qRes.data.questions.length > 0) {
              setDiagnosticQuestions(qRes.data.questions);
              setSummaryPromptText(qRes.data.summaryPrompt);
            }
            if (active) setLoadingQuestions(false);
          } else {
            const catalogPreviews = await runtime.repository.getUnseenCatalogVideos(
              profileId,
              'B2',
              {
                excludeVideoIds: excludedVideoIdsRef.current.slice(-20),
                limit: 3,
              },
            );
            const preview = catalogPreviews[0] ?? null;
            if (preview && active) {
              setVideoPreview(preview);
              setLoadingClip(false);
              setLoadingQuestions(true);
            }

            let ingested;
            if (preview) {
              try {
                ingested = await runtime.youtube.ingestLiveClip({
                  videoId: preview.youtubeVideoId,
                  targetCefr: 'B2',
                  excludeVideoIds: excludedVideoIdsRef.current.slice(-20),
                });
              } catch {
                if (!excludedVideoIdsRef.current.includes(preview.youtubeVideoId)) {
                  excludedVideoIdsRef.current = [
                    ...excludedVideoIdsRef.current,
                    preview.youtubeVideoId,
                  ];
                }
                ingested = await runtime.youtube.ingestLiveClip({
                  interest: primaryInterest,
                  targetCefr: 'B2',
                  excludeVideoIds: excludedVideoIdsRef.current.slice(-20),
                });
              }
            } else {
              ingested = await runtime.youtube.ingestLiveClip({
                interest: primaryInterest,
                targetCefr: 'B2',
                excludeVideoIds: excludedVideoIdsRef.current.slice(-20),
              });
            }
            chosen = ingested.clip;
            if (active && ingested.questionSet.questions.length > 0) {
              setDiagnosticQuestions(ingested.questionSet.questions);
              setSummaryPromptText(ingested.questionSet.summaryPrompt);
            }
            if (active) {
              setVideoPreview(null);
              setLoadingQuestions(false);
            }
          }
        }
        if (!chosen && runtime.useMocks) {
          const candidates = await runtime.youtube.fetchCandidateVideos(
            'B2',
            activeInterests.length > 0 ? activeInterests : ['technology', 'career'],
          );
          if (candidates[0]) {
            chosen = await runtime.youtube.buildClipFromCandidate(candidates[0], 0);
          }
        }
        if (active) {
          setClip(chosen);
          setVideoPreview(null);
        }
      } catch (err) {
        if (active) {
          setVideoPreview(null);
          setClipError(
            err instanceof Error ? err.message : 'Unable to load a live YouTube clip right now.',
          );
        }
      } finally {
        if (active) {
          setLoadingClip(false);
          setLoadingQuestions(false);
        }
      }
    }
    void loadDiagnosticClip();
    return () => {
      active = false;
    };
  }, [clipRetryTick, profileId, primaryInterest, interestsKey, runtime]);

  const handleListeningSummaryCapture = async (capture: RecordingCapture) => {
    if (!profile) return;
    setListeningSummaryError(null);
    setTranscribing(true);
    try {
      const attemptId = stableId('pl_lst');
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
          ? listeningSummary.trim() ||
            'The speaker emphasizes focusing on long-term clarity instead of rushing surface-level wins.'
          : undefined,
        durationMs: capture.durationMs,
      });

      setListeningSummary(stt.transcriptText);
    } catch (err) {
      setListeningSummaryError(
        err instanceof Error ? err.message : 'Unable to transcribe your voice summary.',
      );
    } finally {
      setTranscribing(false);
    }
  };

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
    advanceStage(2);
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

      const nextResult = {
        data: graded.result,
        modelUsed: graded.modelUsed,
        usedFallback: graded.usedFallback,
      };
      resultRef.current = nextResult;
      setResult(nextResult);
      await refreshSkills();
      setStage(4);
      if (route === 'placement' && typeof window !== 'undefined') {
        window.history.replaceState(
          { route: 'placement', placementStage: 4 },
          '',
          buildPlacementStepPath(4),
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to grade placement right now. Retry shortly.',
      );
    } finally {
      setGrading(false);
    }
  };

  const stageItems = [
    { num: '01', label: 'Listening', icon: Headphones },
    { num: '02', label: 'Speaking', icon: Mic },
    { num: '03', label: 'Thinking', icon: Zap },
    { num: '04', label: 'Writing', icon: PenLine },
  ];

  const writingWords =
    writingDraft.trim().length === 0 ? 0 : writingDraft.trim().split(/\s+/).length;

  const avgAssignedScore = result
    ? Math.round(
        (['listening', 'speaking', 'thinking', 'writing'] as SkillType[]).reduce(
          (sum, skill) => sum + result.data.skills[skill].numericScore,
          0,
        ) / 4,
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Full-Width Soft Mist-Slate Header & Progress Banner */}
      <section className="rounded-[26px] bg-[var(--bg-featured)] border border-[var(--border-featured)] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 max-w-[60ch]">
            <p className="font-mono-metric text-xs font-medium text-[var(--ink-tertiary)]">
              Diagnostic baseline · Independent A1–C2
            </p>
            <h1 className="font-display text-[2.15rem] sm:text-[2.7rem] font-semibold tracking-[-0.032em] leading-[1.06] text-[var(--ink-primary)]">
              Performance placement diagnostic
            </h1>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Assigns an independent CEFR tier (A1–C2) to each skill from real spoken and written
              output. Accents are never penalized.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {stage < 4 ? (
              <Badge variant="secondary" className="font-mono-metric">
                Stage {stage + 1} of 4
              </Badge>
            ) : (
              <Badge variant="positive" className="font-mono-metric">
                Completed
              </Badge>
            )}
            <Badge variant="outline" className="font-mono-metric bg-[var(--bg-surface)]">
              <ShieldCheck size={13} className="text-[var(--vermilion)]" aria-hidden="true" />
              <span>Accent-neutral · EVAL_MODEL</span>
            </Badge>
          </div>
        </div>

        {stage < 4 ? (
          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Placement stages">
            {stageItems.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === stage;
              const done = idx < stage;
              return (
                <li
                  key={item.label}
                  className={cn(
                    'flex items-center gap-2.5 px-3.5 py-2.5 rounded-[14px] border text-xs font-semibold transition-colors',
                    active
                      ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border-[var(--obsidian-canvas)] shadow-sm dark:bg-[#f6f7fa] dark:text-[#151a25]'
                      : done
                        ? 'bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)] border-[var(--status-positive-border)]'
                        : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-hairline)]',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-metric text-[10px] font-bold',
                      active
                        ? 'bg-[#FF5232] text-[#171C26]'
                        : done
                          ? 'bg-[var(--status-positive)] text-white'
                          : 'bg-[var(--bg-inset)] text-[var(--ink-tertiary)]',
                    )}
                    aria-hidden="true"
                  >
                    {done ? <Check size={12} strokeWidth={2.5} /> : item.num}
                  </span>
                  <Icon size={13} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </li>
              );
            })}
          </ol>
        ) : null}
      </section>

      {errorMsg ? (
        <p
          role="alert"
          className="text-sm font-medium px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
        >
          {errorMsg}
        </p>
      ) : null}

      {/* Stage 0 — Listening (Asymmetric 2-Column Studio) */}
      {stage === 0 ? (
        <div className="grid gap-6 lg:grid-cols-[1.18fr_0.82fr] items-start">
          <Card className="min-w-0">
            <CardContent className="p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <p className="font-mono-metric text-[11px] font-medium text-[var(--on-vermilion-soft)]">
                    Step 01 · Audio comprehension
                  </p>
                  <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.025em]">
                    1. Listening (subtitles hidden)
                  </h2>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    Watch the real human clip slice below with captions locked off, then answer the
                    implicit questions.
                  </p>
                </div>
              </div>

              {loadingClip ? (
                <div className="rounded-[20px] bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border border-[var(--obsidian-border)] p-8 text-sm font-medium">
                  Loading curated listening video...
                </div>
              ) : clip || videoPreview ? (
                <YouTubeClipPlayer
                  videoId={(clip ?? videoPreview!).youtubeVideoId}
                  title={(clip ?? videoPreview!).title}
                  startSec={clip ? clip.startSec : 0}
                  endSec={clip ? clip.endSec : 60}
                  sourceDurationSec={(clip ?? videoPreview!).sourceDurationSec ?? null}
                  defaultFullVideo={!clip}
                  speakerLabel={(clip ?? videoPreview!).speakerLabel}
                  accentRegion={(clip ?? videoPreview!).accentRegion}
                  offlineMode={isOfflineMode}
                  onVideoUnavailable={(badVideoId) => {
                    if (!excludedVideoIdsRef.current.includes(badVideoId)) {
                      excludedVideoIdsRef.current = [...excludedVideoIdsRef.current, badVideoId];
                    }
                    if (autoSkipCountRef.current < 3) {
                      autoSkipCountRef.current += 1;
                      setClip(null);
                      setVideoPreview(null);
                      setClipRetryTick((prev) => prev + 1);
                    } else {
                      setClip(null);
                      setVideoPreview(null);
                      setClipError(
                        'This YouTube video blocked embedded playback. Click Retry loading clip for another video.',
                      );
                    }
                  }}
                />
              ) : (
                <div className="rounded-[22px] bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border border-[var(--obsidian-border)] p-6 sm:p-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono-metric text-[11px] font-medium bg-[var(--obsidian-card)] border border-[var(--obsidian-border)] rounded-full px-3 py-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#FF5232]" aria-hidden="true" />
                      <span>Subtitles locked off · Live clip unavailable</span>
                    </span>
                    <span className="font-mono-metric text-[11px] text-[var(--obsidian-muted)]">
                      YouTube pipeline
                    </span>
                  </div>

                  <p className="text-sm font-medium leading-relaxed text-[#FFC4B8]">
                    {clipError ??
                      'Could not load a live YouTube clip yet. Check your connection and retry.'}
                  </p>

                  <p className="text-xs leading-relaxed text-[var(--obsidian-muted)] max-w-[54ch]">
                    Retry loading the live clip, or continue answering the implicit diagnostic
                    questions on the right so your placement baseline is not blocked.
                  </p>

                  <Button
                    variant="vermilion"
                    size="sm"
                    onClick={() => {
                      autoSkipCountRef.current = 0;
                      setClipRetryTick((prev) => prev + 1);
                    }}
                  >
                    <RefreshCw size={14} strokeWidth={2.25} aria-hidden="true" />
                    <span>Retry loading clip</span>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardContent className="p-6 space-y-5">
              <div className="space-y-1">
                <h3 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">
                  Implicit response desk
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Focus on speaker intent and trade-offs rather than isolated keywords.
                </p>
              </div>

              {loadingQuestions ? (
                <p className="text-xs font-medium text-[var(--ink-secondary)]">
                  Generating questions for this video...
                </p>
              ) : (
                diagnosticQuestions.map((q) => (
                  <fieldset key={q.id} className="space-y-2.5">
                    <legend className="text-sm font-semibold leading-snug">{q.prompt}</legend>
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
                              'w-full flex items-center gap-3 text-left min-h-[48px] px-3.5 py-2.5 rounded-[var(--radius-control)] border text-sm font-medium cursor-pointer transition-colors',
                              selected
                                ? 'bg-[var(--bg-featured)] border-[var(--ink-primary)] text-[var(--ink-primary)] font-semibold'
                                : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]',
                            )}
                          >
                            <span
                              className={cn(
                                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-metric text-[11px] font-bold',
                                selected
                                  ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f6f7fa] dark:text-[#151a25]'
                                  : 'bg-[var(--bg-surface)] text-[var(--ink-tertiary)] border border-[var(--border-hairline)]',
                              )}
                              aria-hidden="true"
                            >
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span className="leading-snug">{option}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                ))
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="placement-listening-summary" className="font-semibold text-xs">
                    Short summary (1–2 sentences)
                  </Label>
                  <div
                    role="group"
                    aria-label="Short summary input mode"
                    className="inline-flex p-1 rounded-full bg-[var(--bg-inset)]"
                  >
                    <button
                      type="button"
                      aria-pressed={listeningSummaryMode === 'written'}
                      onClick={() => setListeningSummaryMode('written')}
                      className={cn(
                        'min-h-[30px] px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors',
                        listeningSummaryMode === 'written'
                          ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                          : 'text-[var(--ink-secondary)]',
                      )}
                    >
                      Write
                    </button>
                    <button
                      type="button"
                      aria-pressed={listeningSummaryMode === 'voice'}
                      onClick={() => setListeningSummaryMode('voice')}
                      className={cn(
                        'inline-flex items-center gap-1 min-h-[30px] px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors',
                        listeningSummaryMode === 'voice'
                          ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                          : 'text-[var(--ink-secondary)]',
                      )}
                    >
                      <Mic size={12} strokeWidth={2} aria-hidden="true" />
                      <span>Voice</span>
                    </button>
                  </div>
                </div>

                {listeningSummaryMode === 'written' ? (
                  <Textarea
                    id="placement-listening-summary"
                    rows={3}
                    value={listeningSummary}
                    onChange={(e) => setListeningSummary(e.target.value)}
                    placeholder={summaryPromptText}
                  />
                ) : (
                  <div className="space-y-3">
                    <AudioRecorder
                      promptKey="placement-listening-summary"
                      maxSeconds={45}
                      compact
                      disabled={transcribing}
                      onComplete={(capture) => void handleListeningSummaryCapture(capture)}
                    />
                    {transcribing ? (
                      <p className="text-xs font-medium text-[var(--ink-secondary)]">
                        Transcribing your voice summary...
                      </p>
                    ) : null}
                    {listeningSummaryError ? (
                      <p
                        role="alert"
                        className="text-xs font-medium px-3 py-2 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
                      >
                        {listeningSummaryError}
                      </p>
                    ) : null}
                    {listeningSummary.trim().length > 0 ? (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-[var(--ink-tertiary)]">
                          Transcribed voice summary (editable)
                        </p>
                        <Textarea
                          id="placement-listening-summary"
                          rows={3}
                          value={listeningSummary}
                          onChange={(e) => setListeningSummary(e.target.value)}
                          aria-label="Transcribed voice summary"
                        />
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              <Button
                size="lg"
                className="w-full"
                disabled={transcribing}
                onClick={() => advanceStage(1)}
              >
                Continue to Speaking
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Stage 1 — Speaking (Asymmetric 2-Column Studio + Live Telemetry) */}
      {stage === 1 ? (
        <div className="grid gap-6 lg:grid-cols-[1.18fr_0.82fr] items-start">
          <Card className="min-w-0">
            <CardContent className="p-6 space-y-5">
              <div className="space-y-2">
                <p className="font-mono-metric text-[11px] font-medium text-[var(--on-vermilion-soft)]">
                  Step 02 · Spontaneous speech
                </p>
                <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.025em]">
                  2. Speaking output
                </h2>
                <p className="font-display text-[1.15rem] sm:text-[1.25rem] leading-snug text-[var(--ink-primary)] pt-1">
                  &ldquo;Describe one technical or personal project you recently finished and the
                  main trade-off you had to make.&rdquo;
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['Intelligibility', 'Fluency & pacing', 'Natural phrasing', 'Lexical range'].map(
                  (dim) => (
                    <Badge key={dim} variant="secondary" className="text-[11px]">
                      {dim}
                    </Badge>
                  ),
                )}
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
                  rows={5}
                  value={speakingText}
                  onChange={(e) => setSpeakingText(e.target.value)}
                  aria-label="Spoken response transcript"
                  placeholder="Type how you would say it aloud..."
                />
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardContent className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <h3 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">
                    Speech telemetry
                  </h3>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Pauses over {PAUSE_EVENT_THRESHOLD_MS}ms and fillers are tracked without accent
                    penalties.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono-metric">
                <div className="surface-inset p-3.5 space-y-1">
                  <p className="text-[10px] text-[var(--ink-tertiary)]">Duration</p>
                  <p className="text-lg font-semibold text-[var(--ink-primary)]">
                    {speakingTelemetry
                      ? `${(speakingTelemetry.durationMs / 1000).toFixed(1)}s`
                      : '—'}
                  </p>
                </div>
                <div className="surface-inset p-3.5 space-y-1">
                  <p className="text-[10px] text-[var(--ink-tertiary)]">Start latency</p>
                  <p className="text-lg font-semibold text-[var(--ink-primary)]">
                    {speakingTelemetry
                      ? `${(speakingTelemetry.responseLatencyMs / 1000).toFixed(2)}s`
                      : '—'}
                  </p>
                </div>
                <div className="surface-inset p-3.5 space-y-1">
                  <p className="text-[10px] text-[var(--ink-tertiary)]">Fillers</p>
                  <p className="text-lg font-semibold text-[var(--ink-primary)]">
                    {speakingTelemetry ? speakingTelemetry.fillerCount : '—'}
                  </p>
                </div>
                <div className="surface-inset p-3.5 space-y-1">
                  <p className="text-[10px] text-[var(--ink-tertiary)]">
                    Pauses (&gt;= {PAUSE_EVENT_THRESHOLD_MS}ms)
                  </p>
                  <p className="text-lg font-semibold text-[var(--ink-primary)]">
                    {speakingTelemetry ? speakingTelemetry.pauseCount : '—'}
                  </p>
                </div>
              </div>

              {speakingTelemetry ? (
                <p className="text-xs font-mono-metric font-medium text-[var(--ink-secondary)]">
                  Captured: {(speakingTelemetry.durationMs / 1000).toFixed(1)}s · Latency{' '}
                  {(speakingTelemetry.responseLatencyMs / 1000).toFixed(2)}s · Fillers{' '}
                  {speakingTelemetry.fillerCount} · Pauses (&gt;= {PAUSE_EVENT_THRESHOLD_MS}ms){' '}
                  {speakingTelemetry.pauseCount}
                </p>
              ) : null}

              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setSpeakingTypeMode((prev) => !prev)}
              >
                {speakingTypeMode ? 'Use microphone' : 'Type response instead'}
              </Button>

              <div className="flex justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <Button variant="secondary" onClick={() => goBackStage(0)}>
                  Back
                </Button>
                <Button size="lg" disabled={transcribing} onClick={handleGoToThinking}>
                  Continue to Thinking
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Stage 2 — Thinking (2-Column Sprints + Latency Guide) */}
      {stage === 2 ? (
        <div className="grid gap-6 lg:grid-cols-[1.22fr_0.78fr] items-start">
          <div className="space-y-4 min-w-0">
            <div className="space-y-1 px-1">
              <p className="font-mono-metric text-[11px] font-medium text-[var(--on-vermilion-soft)]">
                Step 03 · Anti-translation reflex
              </p>
              <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.025em]">
                3. Thinking in English (latency check)
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                React immediately without translating mentally. Start latency is tracked
                automatically.
              </p>
            </div>

            {THINKING_PROMPTS.map((prompt, idx) => (
              <Card key={prompt}>
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="font-mono-metric text-[11px] font-semibold text-[var(--ink-tertiary)]">
                        Sprint 0{idx + 1}
                      </span>
                      <Label
                        htmlFor={`thinking-${idx}`}
                        className="block font-display text-[1.15rem] font-semibold leading-snug text-[var(--ink-primary)]"
                      >
                        {prompt}
                      </Label>
                    </div>
                    {thinkingLatencies[idx] > 0 ? (
                      <Badge variant="vermilion" className="font-mono-metric shrink-0">
                        {(thinkingLatencies[idx] / 1000).toFixed(1)}s start
                      </Badge>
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
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="min-w-0">
            <CardContent className="p-6 space-y-5">
              <div className="space-y-1">
                <h3 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">
                  Anti-translation guide
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Start speaking as soon as you understand the prompt — even imperfectly.
                </p>
              </div>

              <div className="space-y-2.5 font-mono-metric text-xs">
                <div className="p-3.5 rounded-[14px] bg-[var(--status-positive-bg)] border border-[var(--status-positive-border)] text-[var(--on-positive-soft)] flex items-center justify-between gap-2">
                  <span className="font-bold">&lt; 2.0s</span>
                  <span className="font-sans font-semibold">Instinctive English retrieval</span>
                </div>
                <div className="p-3.5 rounded-[14px] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--on-warning-soft)] flex items-center justify-between gap-2">
                  <span className="font-bold">2.0–4.0s</span>
                  <span className="font-sans font-semibold">Mild planning hesitation</span>
                </div>
                <div className="p-3.5 rounded-[14px] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] text-[var(--on-danger-soft)] flex items-center justify-between gap-2">
                  <span className="font-bold">&gt; 4.0s</span>
                  <span className="font-sans font-semibold">Likely mental L1 translation</span>
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setThinkingTypeMode((prev) => !prev)}
              >
                {thinkingTypeMode ? 'Use microphone' : 'Type response instead'}
              </Button>

              <div className="flex justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <Button variant="secondary" onClick={() => goBackStage(1)}>
                  Back
                </Button>
                <Button size="lg" disabled={transcribing} onClick={() => advanceStage(3)}>
                  Continue to Writing
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Stage 3 — Writing (2-Column Editorial Draft + Grading Checklist) */}
      {stage === 3 ? (
        <div className="grid gap-6 lg:grid-cols-[1.22fr_0.78fr] items-start">
          <Card className="min-w-0">
            <CardContent className="p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <p className="font-mono-metric text-[11px] font-medium text-[var(--on-vermilion-soft)]">
                    Step 04 · Written clarity &amp; transfer
                  </p>
                  <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.025em]">
                    4. Writing sample
                  </h2>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    Write a short message to a manager explaining whether a release date should
                    shift.
                  </p>
                </div>
                <Badge variant="outline" className="font-mono-metric shrink-0">
                  {writingWords} words
                </Badge>
              </div>

              <Textarea
                rows={7}
                value={writingDraft}
                onChange={(e) => setWritingDraft(e.target.value)}
                aria-label="Placement writing draft"
                placeholder="Example: Whether we ship on Friday depends on fixing the login bug..."
              />
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardContent className="p-6 space-y-5">
              <div className="space-y-1">
                <h3 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em]">
                  Diagnostic rubric
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  EVAL_MODEL scores all four submissions together and assigns independent A1–C2
                  tiers.
                </p>
              </div>

              <ul className="space-y-2.5 text-xs text-[var(--ink-secondary)]">
                <li className="surface-inset p-3.5">
                  <span className="font-semibold text-[var(--ink-primary)] block mb-0.5">
                    CEFR A1–C2 baseline
                  </span>
                  Each skill gets its own independent tier so strong listening never masks speaking
                  hesitation.
                </li>
                <li className="surface-inset p-3.5">
                  <span className="font-semibold text-[var(--ink-primary)] block mb-0.5">
                    L1 transfer detection
                  </span>
                  Flags direct French, Arabic, and Darja prepositions, articles, and false friends.
                </li>
                <li className="surface-inset p-3.5">
                  <span className="font-semibold text-[var(--ink-primary)] block mb-0.5">
                    Tone &amp; clarity
                  </span>
                  Measures conciseness and natural executive phrasing under realistic context.
                </li>
              </ul>

              <div className="flex justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <Button variant="secondary" onClick={() => goBackStage(2)}>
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
        </div>
      ) : null}

      {/* Stage 4 — Diagnostic Report */}
      {stage === 4 && result ? (
        <div className="space-y-6">
          <section className="rounded-[24px] bg-[var(--bg-featured)] border border-[var(--border-featured)] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-[60ch]">
              <div className="flex items-center gap-2 text-[var(--on-positive-soft)]">
                <CheckCircle2 size={20} strokeWidth={2.25} aria-hidden="true" />
                <span className="font-mono-metric text-xs font-semibold">Baseline saved</span>
              </div>
              <h2 className="font-display text-[1.9rem] sm:text-[2.25rem] font-semibold tracking-[-0.03em] leading-tight">
                Initial CEFR levels assigned
              </h2>
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                {result.data.overallSummary}
              </p>
              <p className="text-xs font-mono-metric text-[var(--ink-tertiary)]">
                Model: {result.modelUsed} {result.usedFallback ? '(fallback)' : '(validated JSON)'}
              </p>
            </div>

            <div className="flex flex-col items-center gap-3 shrink-0">
              <FluencyArcGauge
                value={avgAssignedScore}
                label="Baseline avg"
                size={156}
                accentColor="var(--vermilion)"
                trackColor="var(--border-strong)"
                valueColor="var(--ink-primary)"
                labelColor="var(--ink-tertiary)"
              />
              <Button size="lg" onClick={() => setRoute('dashboard')}>
                Go to Dashboard
              </Button>
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            {(['listening', 'speaking', 'thinking', 'writing'] as SkillType[]).map((skill) => {
              const grade = result.data.skills[skill];
              return (
                <Card key={skill}>
                  <CardContent className="p-6 flex items-start gap-4">
                    <SkillProgressRing
                      value={grade.numericScore}
                      size={70}
                      strokeWidth={6}
                      color={STAGE_COLORS[skill]}
                      trackColor="var(--bg-inset)"
                    >
                      <span className="font-mono-metric text-sm font-semibold">
                        {grade.cefrLevel}
                      </span>
                    </SkillProgressRing>
                    <div className="space-y-1.5 min-w-0">
                      <span className="font-display text-lg font-semibold">
                        {SKILL_LABELS[skill]}
                      </span>
                      <p className="text-xs font-mono-metric font-medium text-[var(--ink-secondary)]">
                        {Math.round(grade.numericScore)}/100 · {Math.round(grade.confidence * 100)}%
                        conf.
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {grade.rationale}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
