import { CheckCircle2, Eye, Headphones, Mic, SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ListeningClip, ListeningQuestion } from '../../domain/types';
import { cn } from '../../lib/utils';
import { useApp } from '../../state/AppContext';
import { AudioRecorder } from '../audio/AudioRecorder';
import { CefrBadge } from '../layout/CefrBadge';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Separator } from '../ui/separator';
import { Textarea } from '../ui/textarea';
import { YouTubeClipPlayer } from './YouTubeClipPlayer';

export function ListeningStudio() {
  const { runtime, profile, getSkillLevel, refreshSkills, isOfflineMode } = useApp();
  const [clip, setClip] = useState<ListeningClip | null>(null);
  const [questionSet, setQuestionSet] = useState<ListeningQuestion | null>(null);
  const [cacheHit, setCacheHit] = useState(false);
  const [clipIdx, setClipIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [summaryMode, setSummaryMode] = useState<'written' | 'spoken'>('written');
  const [summaryText, setSummaryText] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [summaryScore, setSummaryScore] = useState<number | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const learnerCefr = getSkillLevel('listening')?.cefrLevel ?? 'B2';
  const interests = profile?.interests ?? ['technology', 'career'];

  useEffect(() => {
    let active = true;
    async function loadClip() {
      setLoading(true);
      setErrorMsg(null);
      setSubmitted(false);
      setTranscriptOpen(false);
      setAnswers({});
      setSummaryText('');
      setSummaryScore(null);

      try {
        let built: ListeningClip | null = null;
        let preloadedQuestions: ListeningQuestion | null = null;
        if (!runtime.useMocks && profile) {
          const unseen = await runtime.repository.getUnseenListeningClips(
            profile.id,
            learnerCefr,
            interests,
            5,
          );
          if (clipIdx < unseen.length) {
            built = unseen[clipIdx];
          } else {
            const ingested = await runtime.youtube.ingestLiveClip({
              interest: interests[0],
              targetCefr: learnerCefr,
            });
            built = ingested.clip;
            preloadedQuestions = ingested.questionSet;
          }
        }
        if (!built && runtime.useMocks) {
          const candidates = await runtime.youtube.fetchCandidateVideos(learnerCefr, interests);
          const chosen = candidates[clipIdx % candidates.length];
          built = await runtime.youtube.buildClipFromCandidate(chosen, 0);
        }
        if (!built) {
          if (active) {
            setErrorMsg('No listening clips available yet. Seed youtube_channels to load clips.');
            setLoading(false);
          }
          return;
        }
        const qResult = preloadedQuestions
          ? { data: preloadedQuestions, fromCache: false }
          : await runtime.youtube.generateQuestions(built, learnerCefr);
        if (!active) return;
        setClip(built);
        setQuestionSet(qResult.data);
        setCacheHit(qResult.fromCache);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load listening clip.');
        setLoading(false);
      }
    }
    void loadClip();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipIdx, learnerCefr, runtime]);

  const handleSubmit = async () => {
    if (!profile || !clip || !questionSet) return;
    setErrorMsg(null);
    try {
      const correctCount = questionSet.questions.filter(
        (q) => answers[q.id] === q.correctIndex,
      ).length;
      const qScore = Math.round((correctCount / questionSet.questions.length) * 100);
      const graded = await runtime.grading.gradeAttempt({
        skill: 'listening',
        sessionType: 'daily',
        prompt: questionSet.summaryPrompt,
        transcript: summaryText || 'Spoken summary captured via microphone.',
        fillerCount: 0,
        pauseEvents: [],
        responseLatencyMs: null,
        targetCefr: learnerCefr,
      });
      const combined = Math.round(qScore * 0.6 + graded.result.rubric.overallScore * 0.4);
      setSummaryScore(combined);
      setSubmitted(true);
      await runtime.repository.recordSkillSessionCompletion(profile.id, 'listening', combined);
      await refreshSkills();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grade summary right now.');
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-[var(--ink-secondary)]">
          Slicing 45–90s human YouTube clip and verifying WPM + slang density...
        </CardContent>
      </Card>
    );
  }

  if (errorMsg && !clip) {
    return (
      <section
        role="alert"
        className="p-6 rounded-[var(--radius-card)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-sm text-[var(--on-danger-soft)]"
      >
        {errorMsg}
      </section>
    );
  }

  if (!clip || !questionSet) {
    return null;
  }

  return (
    <div className="space-y-5 surface-enter">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em] flex items-center gap-2.5">
            <Headphones
              size={22}
              strokeWidth={1.75}
              className="text-[var(--on-accent-soft)]"
              aria-hidden="true"
            />
            <span>Listening studio</span>
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-[60ch]">
            Real 45–90s human clips with captions locked off. Answer implicit comprehension checks
            before unlocking the transcript.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => setClipIdx((prev) => prev + 1)}
          className="w-full sm:w-auto shrink-0"
        >
          <span>Next clip</span>
          <SkipForward size={14} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </header>

      {errorMsg ? (
        <p
          role="alert"
          className="text-sm px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
        >
          {errorMsg}
        </p>
      ) : null}

      {/* Telemetry Pills Strip */}
      <div className="flex flex-wrap items-center gap-2 text-xs font-mono-metric">
        <CefrBadge level={clip.verifiedCefr} size="sm" />
        <Badge variant="secondary" className="font-mono-metric">
          {clip.durationSec}s
        </Badge>
        <Badge variant="secondary" className="font-mono-metric">
          {clip.wpm} WPM
        </Badge>
        <Badge variant="secondary" className="font-mono-metric">
          Slang {Math.round(clip.slangDensityScore * 100)}%
        </Badge>
        {cacheHit ? <Badge variant="positive">Questions cached</Badge> : null}
      </div>

      {/* Stitch 2-Column Studio Grid: Media Monitor Left / Comprehension Right */}
      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.95fr] items-start">
        <div className="space-y-4 min-w-0">
          <YouTubeClipPlayer
            videoId={clip.youtubeVideoId}
            title={clip.title}
            startSec={clip.startSec}
            endSec={clip.endSec}
            speakerLabel={clip.speakerLabel}
            accentRegion={clip.accentRegion}
            offlineMode={isOfflineMode}
          />

          {/* Transcript Panel (locked until submission) */}
          <Card>
            <CardContent className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Transcript</h2>
                {submitted ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setTranscriptOpen((prev) => !prev)}
                  >
                    <Eye size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>{transcriptOpen ? 'Hide transcript' : 'Reveal transcript'}</span>
                  </Button>
                ) : (
                  <Badge variant="outline" className="text-[11px]">
                    Locked until submit
                  </Badge>
                )}
              </div>

              {submitted && transcriptOpen ? (
                <div className="surface-inset p-4 text-sm leading-relaxed space-y-1.5">
                  <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
                    Transcript ({clip.transcriptSource})
                  </p>
                  <p className="text-[var(--ink-primary)]">{clip.transcriptText}</p>
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-tertiary)]">
                  {submitted
                    ? 'Select Reveal transcript above to inspect the full speaker wording.'
                    : 'Transcript unlocks automatically after you submit your comprehension answers.'}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="min-w-0">
          <CardContent className="p-5 space-y-5">
            <div className="space-y-0.5">
              <p className="font-mono-metric text-[11px] uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
                Implicit comprehension
              </p>
              <h2 className="text-base font-semibold tracking-[-0.015em]">
                {questionSet.questions.length} checks from tone &amp; implication
              </h2>
            </div>

            {questionSet.questions.map((q) => (
              <fieldset key={q.id} className="space-y-2">
                <legend className="text-sm font-medium leading-snug">{q.prompt}</legend>
                <div className="space-y-2">
                  {q.options.map((option, optIdx) => {
                    const selected = answers[q.id] === optIdx;
                    const isCorrect = submitted && optIdx === q.correctIndex;
                    const isWrong = submitted && selected && optIdx !== q.correctIndex;
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={submitted}
                        aria-pressed={selected}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={cn(
                          'w-full text-left min-h-[44px] px-3.5 py-2.5 rounded-[var(--radius-control)] text-sm leading-snug cursor-pointer border transition-colors duration-100',
                          isCorrect
                            ? 'bg-[var(--status-positive-bg)] border-[var(--status-positive)] text-[var(--ink-primary)]'
                            : isWrong
                              ? 'bg-[var(--status-danger-bg)] border-[var(--status-danger)] text-[var(--ink-primary)]'
                              : selected
                                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--on-accent-soft)] font-medium'
                                : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]',
                        )}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                {submitted ? (
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {q.explanation}
                  </p>
                ) : null}
              </fieldset>
            ))}

            <Separator />

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Summary follow-up
                </h3>
                <div className="inline-flex p-0.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                  <button
                    type="button"
                    aria-pressed={summaryMode === 'written'}
                    onClick={() => setSummaryMode('written')}
                    className={cn(
                      'min-h-[32px] px-3 rounded-[var(--radius-thumb)] text-xs font-medium cursor-pointer transition-colors duration-100',
                      summaryMode === 'written'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--ink-secondary)] border border-transparent',
                    )}
                  >
                    Written
                  </button>
                  <button
                    type="button"
                    aria-pressed={summaryMode === 'spoken'}
                    onClick={() => setSummaryMode('spoken')}
                    className={cn(
                      'inline-flex items-center gap-1 min-h-[32px] px-3 rounded-[var(--radius-thumb)] text-xs font-medium cursor-pointer transition-colors duration-100',
                      summaryMode === 'spoken'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--ink-secondary)] border border-transparent',
                    )}
                  >
                    <Mic size={12} strokeWidth={1.75} aria-hidden="true" />
                    <span>Spoken</span>
                  </button>
                </div>
              </div>

              <p className="text-xs text-[var(--ink-tertiary)]">{questionSet.summaryPrompt}</p>

              {summaryMode === 'written' ? (
                <Textarea
                  rows={3}
                  value={summaryText}
                  onChange={(e) => setSummaryText(e.target.value)}
                  aria-label="Listening summary"
                  placeholder="Write 1–2 sentences summarizing the implied message..."
                />
              ) : (
                <AudioRecorder
                  promptKey={clip.id}
                  maxSeconds={45}
                  compact
                  onComplete={(capture) =>
                    setSummaryText(
                      `Spoken summary (${Math.round(capture.durationMs / 1000)}s) captured for implicit meaning check.`,
                    )
                  }
                />
              )}
            </div>

            {submitted && summaryScore !== null ? (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[var(--radius-control)] border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)]">
                <span className="inline-flex items-center gap-1.5 text-sm font-mono-metric font-semibold">
                  <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Session score {summaryScore}/100</span>
                </span>
              </div>
            ) : (
              <Button className="w-full" onClick={() => void handleSubmit()}>
                Submit answers &amp; reveal transcript
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
