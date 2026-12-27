import { CheckCircle2, Eye, Headphones, Mic } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ListeningClip, ListeningQuestion } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { AudioRecorder } from '../audio/AudioRecorder';
import { CefrBadge } from '../layout/CefrBadge';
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
      <section className="surface-card p-6 text-sm" style={{ color: 'var(--ink-secondary)' }}>
        Slicing 45–90s human YouTube clip and verifying WPM + slang density...
      </section>
    );
  }

  if (errorMsg && !clip) {
    return (
      <section
        role="alert"
        className="surface-card p-6 text-sm"
        style={{ color: 'var(--status-danger)', backgroundColor: 'var(--status-danger-bg)' }}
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
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <Headphones
              size={22}
              strokeWidth={1.75}
              style={{ color: 'var(--accent)' }}
              aria-hidden="true"
            />
            <span>Listening studio</span>
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
            Real human speech sliced to 45–90s. Subtitles stay locked off until you submit answers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setClipIdx((prev) => prev + 1)}
          className="btn-secondary shrink-0"
        >
          Next clip
        </button>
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
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-metric">
          <div className="flex flex-wrap items-center gap-2">
            <CefrBadge level={clip.verifiedCefr} size="sm" />
            <span
              className="px-2 py-0.5 rounded-full"
              style={{ backgroundColor: 'var(--bg-inset)' }}
            >
              {clip.durationSec}s
            </span>
            <span
              className="px-2 py-0.5 rounded-full"
              style={{ backgroundColor: 'var(--bg-inset)' }}
            >
              {clip.wpm} WPM
            </span>
            <span
              className="px-2 py-0.5 rounded-full"
              style={{ backgroundColor: 'var(--bg-inset)' }}
            >
              Slang {Math.round(clip.slangDensityScore * 100)}%
            </span>
          </div>
          {cacheHit ? (
            <span style={{ color: 'var(--status-positive)' }}>Questions cached</span>
          ) : null}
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
      </section>

      <section className="surface-card p-6 space-y-5">
        <h2 className="text-base font-semibold">Implicit comprehension questions</h2>
        {questionSet.questions.map((q) => (
          <fieldset key={q.id} className="space-y-2">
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
                    className="w-full text-left min-h-[44px] px-3.5 py-2 rounded-lg text-sm cursor-pointer"
                    style={{
                      backgroundColor: isCorrect
                        ? 'var(--status-positive-bg)'
                        : isWrong
                          ? 'var(--status-danger-bg)'
                          : selected
                            ? 'var(--accent-soft)'
                            : 'var(--bg-inset)',
                      border: `1px solid ${
                        isCorrect
                          ? 'var(--status-positive)'
                          : isWrong
                            ? 'var(--status-danger)'
                            : selected
                              ? 'var(--accent)'
                              : 'var(--border-hairline)'
                      }`,
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {submitted ? (
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {q.explanation}
              </p>
            ) : null}
          </fieldset>
        ))}

        <div className="space-y-3 pt-2" style={{ borderTop: '1px solid var(--border-hairline)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Summary follow-up</h3>
            <div
              className="inline-flex p-0.5 rounded-lg"
              style={{ backgroundColor: 'var(--bg-inset)' }}
            >
              <button
                type="button"
                aria-pressed={summaryMode === 'written'}
                onClick={() => setSummaryMode('written')}
                className="min-h-[34px] px-3 rounded text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: summaryMode === 'written' ? 'var(--bg-surface)' : 'transparent',
                  color: summaryMode === 'written' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                }}
              >
                Written
              </button>
              <button
                type="button"
                aria-pressed={summaryMode === 'spoken'}
                onClick={() => setSummaryMode('spoken')}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: summaryMode === 'spoken' ? 'var(--bg-surface)' : 'transparent',
                  color: summaryMode === 'spoken' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                }}
              >
                <Mic size={12} strokeWidth={1.75} aria-hidden="true" />
                <span>Spoken</span>
              </button>
            </div>
          </div>

          <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            {questionSet.summaryPrompt}
          </p>

          {summaryMode === 'written' ? (
            <textarea
              rows={3}
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              aria-label="Listening summary"
              placeholder="Write 2–3 sentences summarizing the implied message..."
              className="w-full p-3 rounded-lg text-sm"
              style={{
                backgroundColor: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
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

        <div className="flex flex-wrap items-center justify-between gap-3">
          {submitted && summaryScore !== null ? (
            <span
              className="inline-flex items-center gap-1.5 text-sm font-mono-metric font-semibold"
              style={{ color: 'var(--status-positive)' }}
            >
              <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Session score {summaryScore}/100</span>
            </span>
          ) : (
            <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              Transcript unlocks after submitting.
            </span>
          )}

          {!submitted ? (
            <button type="button" onClick={() => void handleSubmit()} className="btn-primary">
              Submit answers &amp; reveal transcript
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTranscriptOpen((prev) => !prev)}
              className="btn-secondary"
            >
              <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{transcriptOpen ? 'Hide transcript' : 'Reveal transcript'}</span>
            </button>
          )}
        </div>

        {submitted && transcriptOpen ? (
          <div className="surface-inset p-4 text-sm leading-relaxed">
            <p
              className="font-mono-metric text-xs mb-1.5"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Transcript ({clip.transcriptSource})
            </p>
            <p>{clip.transcriptText}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
