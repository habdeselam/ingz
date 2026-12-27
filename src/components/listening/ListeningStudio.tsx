import { CheckCircle2, Eye, Headphones, Mic } from 'lucide-react';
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
        className="p-6 rounded-[var(--radius-card)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-sm text-[var(--status-danger)]"
      >
        {errorMsg}
      </section>
    );
  }

  if (!clip || !questionSet) {
    return null;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em] flex items-center gap-2.5">
            <Headphones
              size={22}
              strokeWidth={1.75}
              className="text-[var(--accent)]"
              aria-hidden="true"
            />
            <span>Listening studio</span>
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Real human speech sliced to 45–90s. Subtitles stay locked off until you submit answers.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => setClipIdx((prev) => prev + 1)}
          className="shrink-0"
        >
          Next clip
        </Button>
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-metric">
            <div className="flex flex-wrap items-center gap-2">
              <CefrBadge level={clip.verifiedCefr} size="sm" />
              <Badge variant="default" className="font-mono-metric">
                {clip.durationSec}s
              </Badge>
              <Badge variant="default" className="font-mono-metric">
                {clip.wpm} WPM
              </Badge>
              <Badge variant="default" className="font-mono-metric">
                Slang {Math.round(clip.slangDensityScore * 100)}%
              </Badge>
            </div>
            {cacheHit ? <Badge variant="positive">Questions cached</Badge> : null}
          </div>

          <YouTubeClipPlayer
            videoId={clip.youtubeVideoId}
            title={clip.title}
            startSec={clip.startSec}
            endSec={clip.endSec}
            speakerLabel={clip.speakerLabel}
            accentRegion={clip.accentRegion}
            offlineMode={isOfflineMode}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-semibold tracking-[-0.015em]">
            Implicit comprehension questions
          </h2>
          {questionSet.questions.map((q) => (
            <fieldset key={q.id} className="space-y-2.5">
              <legend className="text-sm font-medium">{q.prompt}</legend>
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
                        'w-full text-left min-h-[44px] px-4 py-2.5 rounded-[var(--radius-control)] text-sm cursor-pointer border transition-colors',
                        isCorrect
                          ? 'bg-[var(--status-positive-bg)] border-[var(--status-positive)] text-[var(--ink-primary)]'
                          : isWrong
                            ? 'bg-[var(--status-danger-bg)] border-[var(--status-danger)] text-[var(--ink-primary)]'
                            : selected
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink-primary)]'
                              : 'bg-[var(--bg-inset)] border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]',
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
              <h3 className="text-sm font-semibold">Summary follow-up</h3>
              <div className="inline-flex p-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                <button
                  type="button"
                  aria-pressed={summaryMode === 'written'}
                  onClick={() => setSummaryMode('written')}
                  className={cn(
                    'min-h-[34px] px-3 rounded-[6px] text-xs font-medium cursor-pointer transition-colors',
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
                    'inline-flex items-center gap-1 min-h-[34px] px-3 rounded-[6px] text-xs font-medium cursor-pointer transition-colors',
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

            <p className="text-xs text-[var(--ink-secondary)]">{questionSet.summaryPrompt}</p>

            {summaryMode === 'written' ? (
              <Textarea
                rows={3}
                value={summaryText}
                onChange={(e) => setSummaryText(e.target.value)}
                aria-label="Listening summary"
                placeholder="Write 2–3 sentences summarizing the implied message..."
              />
            ) : (
              <AudioRecorder
                promptKey={clip.id}
                maxSeconds={45}
                onComplete={(capture) =>
                  setSummaryText(
                    `Spoken summary (${Math.round(capture.durationMs / 1000)}s) captured for implicit meaning check.`,
                  )
                }
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {submitted && summaryScore !== null ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-mono-metric font-semibold text-[var(--status-positive)]">
                <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Session score {summaryScore}/100</span>
              </span>
            ) : (
              <span className="text-xs text-[var(--ink-secondary)]">
                Transcript unlocks after submitting.
              </span>
            )}

            {!submitted ? (
              <Button onClick={() => void handleSubmit()}>
                Submit answers &amp; reveal transcript
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setTranscriptOpen((prev) => !prev)}>
                <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>{transcriptOpen ? 'Hide transcript' : 'Reveal transcript'}</span>
              </Button>
            )}
          </div>

          {submitted && transcriptOpen ? (
            <div className="surface-inset p-4 text-sm leading-relaxed space-y-1.5">
              <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
                Transcript ({clip.transcriptSource})
              </p>
              <p>{clip.transcriptText}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
