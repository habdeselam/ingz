import { CheckCircle2, Eye, Headphones, Mic, PenLine, SkipForward, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getCuratedPlaylistsForCefr } from '../../data/curatedEnglishPlaylists';
import type { ListeningClip, ListeningQuestion, YouTubePlaylist } from '../../domain/types';
import { cn } from '../../lib/utils';
import { useApp, type PracticeTab } from '../../state/AppContext';
import { AudioRecorder } from '../audio/AudioRecorder';
import { CefrBadge } from '../layout/CefrBadge';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Input } from '../ui/input';
import { Separator } from '../ui/separator';
import { Textarea } from '../ui/textarea';
import { YouTubeClipPlayer } from './YouTubeClipPlayer';

const STUDIO_SWITCH: ReadonlyArray<{ id: PracticeTab; label: string; icon: typeof Headphones }> = [
  { id: 'listening', label: 'Listening', icon: Headphones },
  { id: 'speaking', label: 'Speaking', icon: Mic },
  { id: 'thinking', label: 'Thinking', icon: Zap },
  { id: 'writing', label: 'Writing', icon: PenLine },
];

export function ListeningStudio() {
  const { runtime, profile, getSkillLevel, refreshSkills, isOfflineMode, setPracticeTab } =
    useApp();
  const [clip, setClip] = useState<ListeningClip | null>(null);
  const [questionSet, setQuestionSet] = useState<ListeningQuestion | null>(null);
  const [cacheHit, setCacheHit] = useState(false);
  const [clipIdx, setClipIdx] = useState(0);
  const [retryTick, setRetryTick] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [summaryMode, setSummaryMode] = useState<'written' | 'spoken'>('written');
  const [summaryText, setSummaryText] = useState('');
  const [predictionText, setPredictionText] = useState('');
  const [retellCaptured, setRetellCaptured] = useState(false);
  const [dictationText, setDictationText] = useState('');
  const [reductionRevealed, setReductionRevealed] = useState(false);
  const [activeWindowIdx, setActiveWindowIdx] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [summaryScore, setSummaryScore] = useState<number | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const loadedVideoIdsRef = useRef<string[]>([]);
  const autoSkipCountRef = useRef(0);

  const learnerCefr = getSkillLevel('listening')?.cefrLevel ?? 'B2';
  const profileId = profile?.id ?? null;
  const interests = profile?.interests ?? ['technology', 'career'];
  const interestsKey = interests.join(',');

  const selectedPlaylist = useMemo(
    () => playlists.find((pl) => pl.playlistId === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId],
  );
  const totalPlaylistVideos = useMemo(
    () => playlists.reduce((sum, pl) => sum + pl.videoCount, 0),
    [playlists],
  );

  useEffect(() => {
    setSelectedPlaylistId(null);
    setClipIdx(0);
  }, [learnerCefr]);

  useEffect(() => {
    let active = true;
    async function loadPlaylists() {
      try {
        const list = await runtime.repository.getListeningPlaylistsByCefr(learnerCefr);
        if (active) setPlaylists(list);
      } catch {
        if (active && runtime.useMocks) {
          setPlaylists(getCuratedPlaylistsForCefr(learnerCefr));
        } else if (active) {
          setPlaylists([]);
        }
      }
    }
    void loadPlaylists();
    return () => {
      active = false;
    };
  }, [runtime, learnerCefr]);

  useEffect(() => {
    let active = true;
    const activeInterests = interestsKey ? interestsKey.split(',') : ['technology', 'career'];
    async function loadClip() {
      setLoading(true);
      setErrorMsg(null);
      setClip(null);
      setQuestionSet(null);
      setSubmitted(false);
      setTranscriptOpen(false);
      setAnswers({});
      setSummaryText('');
      setSummaryScore(null);
      setPredictionText('');
      setRetellCaptured(false);
      setDictationText('');
      setReductionRevealed(false);
      setActiveWindowIdx(null);

      try {
        let built: ListeningClip | null = null;
        let preloadedQuestions: ListeningQuestion | null = null;
        if (!runtime.useMocks && profileId) {
          const unseen = await runtime.repository.getUnseenListeningClips(
            profileId,
            learnerCefr,
            activeInterests,
            selectedPlaylistId ? 15 : 5,
          );
          const levelUnseen = unseen.filter((item) => item.verifiedCefr === learnerCefr);
          if (selectedPlaylistId) {
            const matchingUnseen = selectedPlaylist
              ? levelUnseen.filter((item) => item.playlistId === selectedPlaylist.id)
              : [];
            if (clipIdx < matchingUnseen.length) {
              built = matchingUnseen[clipIdx];
            } else {
              const ingested = await runtime.youtube.ingestLiveClip({
                playlistIds: [selectedPlaylistId],
                targetCefr: learnerCefr,
                excludeVideoIds: loadedVideoIdsRef.current.slice(-20),
              });
              built = ingested.clip;
              preloadedQuestions = ingested.questionSet;
            }
          } else if (clipIdx < levelUnseen.length) {
            built = levelUnseen[clipIdx];
          } else {
            const ingested = await runtime.youtube.ingestLiveClip({
              interest: activeInterests[clipIdx % activeInterests.length],
              targetCefr: learnerCefr,
              excludeVideoIds: loadedVideoIdsRef.current.slice(-20),
            });
            built = ingested.clip;
            preloadedQuestions = ingested.questionSet;
          }
        }
        if (!built && runtime.useMocks) {
          const candidates = await runtime.youtube.fetchCandidateVideos(
            learnerCefr,
            activeInterests,
          );
          const levelMatched = candidates.filter((c) => c.cefrHint === learnerCefr);
          const basePool = levelMatched.length > 0 ? levelMatched : candidates;
          const accentFiltered = selectedPlaylist
            ? basePool.filter((c) => c.accentRegion === selectedPlaylist.accentRegion)
            : [];
          const pool = accentFiltered.length > 0 ? accentFiltered : basePool;
          const chosen = pool[clipIdx % pool.length];
          built = await runtime.youtube.buildClipFromCandidate(chosen, 0);
        }
        if (!built) {
          if (active) {
            setErrorMsg(
              `No ${learnerCefr} listening clips available yet. Retry to ingest from curated ${learnerCefr} playlists.`,
            );
            setLoading(false);
          }
          return;
        }
        const qResult = preloadedQuestions
          ? { data: preloadedQuestions, fromCache: false }
          : await runtime.youtube.generateQuestions(built, learnerCefr);
        if (!active) return;
        if (!loadedVideoIdsRef.current.includes(built.youtubeVideoId)) {
          loadedVideoIdsRef.current = [...loadedVideoIdsRef.current, built.youtubeVideoId];
        }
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
  }, [
    clipIdx,
    retryTick,
    learnerCefr,
    profileId,
    interestsKey,
    selectedPlaylistId,
    selectedPlaylist,
    runtime,
  ]);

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
      try {
        await runtime.repository.markListeningVideoWatched(profile.id, clip);
      } catch {
        // Best-effort watched tracking so grading UI never breaks offline.
      }
      await refreshSkills();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grade summary right now.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Persistent 4-Skill Studio Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Practice studio switcher"
          className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex gap-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)] p-1"
        >
          {STUDIO_SWITCH.map((item) => {
            const Icon = item.icon;
            const active = item.id === 'listening';
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPracticeTab(item.id)}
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

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            autoSkipCountRef.current = 0;
            setClipIdx((prev) => prev + 1);
          }}
          className="shrink-0"
        >
          <span>Next clip</span>
          <SkipForward size={14} strokeWidth={2} aria-hidden="true" />
        </Button>
      </div>

      <header className="space-y-1.5">
        <p className="font-mono-metric text-xs text-[var(--ink-tertiary)]">
          Listening cinema · Target {learnerCefr}
        </p>
        <h1 className="font-display text-[2.15rem] sm:text-[2.6rem] font-semibold tracking-[-0.032em] leading-[1.06]">
          Listening studio
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-[58ch]">
          Curated 2023+ {learnerCefr} videos (5–35 min) with AI questions generated from each
          video&apos;s transcript and captions locked off.
        </p>
      </header>

      {playlists.length > 0 ? (
        <section aria-label={`Curated ${learnerCefr} listening playlists`} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono-metric text-[11px] font-medium text-[var(--ink-tertiary)]">
              Curated {learnerCefr} listening playlists · {totalPlaylistVideos} videos
            </p>
            {selectedPlaylist?.focusSummary ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                {selectedPlaylist.channelTitle} — {selectedPlaylist.focusSummary}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={selectedPlaylistId === null}
              onClick={() => {
                autoSkipCountRef.current = 0;
                setSelectedPlaylistId(null);
                setClipIdx(0);
              }}
              className={cn(
                'min-h-[34px] px-3 rounded-full text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap',
                selectedPlaylistId === null
                  ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border-[var(--obsidian-canvas)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                  : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]',
              )}
            >
              Auto · {learnerCefr} track
            </button>
            {playlists.map((pl) => {
              const active = selectedPlaylistId === pl.playlistId;
              return (
                <button
                  key={pl.playlistId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    autoSkipCountRef.current = 0;
                    setSelectedPlaylistId(pl.playlistId);
                    setClipIdx(0);
                  }}
                  className={cn(
                    'min-h-[34px] px-3 rounded-full text-xs font-medium border cursor-pointer transition-colors whitespace-nowrap',
                    active
                      ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border-[var(--obsidian-canvas)] dark:bg-[#f7f7f5] dark:text-[#090a0f] font-semibold'
                      : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]',
                  )}
                >
                  <span>{pl.title}</span>{' '}
                  <span className="font-mono-metric opacity-75">· {pl.videoCount}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {loading ? (
        <Card>
          <CardContent className="p-8 text-sm font-medium text-[var(--ink-secondary)]">
            Slicing 45–90s human YouTube clip and verifying WPM + slang density...
          </CardContent>
        </Card>
      ) : null}

      {!loading && errorMsg && !clip ? (
        <Card className="border-[var(--status-danger-border)]">
          <CardContent className="p-6 sm:p-8 space-y-4">
            <p
              role="alert"
              className="text-sm font-semibold px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
            >
              {errorMsg}
            </p>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)] max-w-[60ch]">
              You can retry loading a clip below, try the next clip, or switch directly to Speaking,
              Thinking, or Writing using the studio bar above.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button onClick={() => setRetryTick((prev) => prev + 1)}>Retry loading clip</Button>
              <Button variant="secondary" onClick={() => setClipIdx((prev) => prev + 1)}>
                Try next clip
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {!loading && errorMsg && clip ? (
        <p
          role="alert"
          className="text-sm font-medium px-4 py-3 rounded-[var(--radius-control)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--on-danger-soft)]"
        >
          {errorMsg}
        </p>
      ) : null}

      {!loading && clip && questionSet ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-metric">
            <CefrBadge level={clip.verifiedCefr} size="sm" />
            <Badge variant="outline" className="font-sans font-semibold">
              {clip.speakerLabel}
            </Badge>
            {clip.playlistTitle ? (
              <Badge variant="outline" className="font-sans">
                {clip.playlistTitle}
              </Badge>
            ) : null}
            {clip.publishedAt && Number.isFinite(Date.parse(clip.publishedAt)) ? (
              <Badge variant="secondary" className="font-mono-metric">
                {new Date(clip.publishedAt).getUTCFullYear()}
              </Badge>
            ) : null}
            <Badge variant="secondary" className="font-mono-metric">
              {clip.sourceDurationSec && clip.sourceDurationSec >= 300
                ? `${Math.round(clip.sourceDurationSec / 60)} min`
                : `${clip.durationSec}s`}
            </Badge>
            <Badge variant="secondary" className="font-mono-metric">
              {clip.wpm} WPM
            </Badge>
            {clip.spm ? (
              <Badge variant="secondary" className="font-mono-metric">
                {clip.spm} SPM
              </Badge>
            ) : null}
            {clip.lexicalCoverage ? (
              <Badge variant="secondary" className="font-mono-metric">
                Coverage {Math.round(clip.lexicalCoverage * 100)}%
              </Badge>
            ) : null}
            <Badge variant="secondary" className="font-mono-metric">
              Slang {Math.round(clip.slangDensityScore * 100)}%
            </Badge>
            {cacheHit ? <Badge variant="positive">Questions cached</Badge> : null}
          </div>

          {/* 6-Step Sandwich + Micro-Decoding Sequence */}
          <ol
            aria-label="Listening sandwich steps"
            className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[11px] font-mono-metric"
          >
            {[
              { label: '1. Predict (10s)', done: predictionText.trim().length > 0 },
              { label: '2. Play 1', done: retellCaptured || submitted },
              { label: '3. 30s Retell', done: retellCaptured },
              { label: '4. Play 2', done: submitted },
              { label: '5. Check', done: submitted },
              { label: '6. Micro-Decode', done: reductionRevealed },
            ].map((step) => (
              <li
                key={step.label}
                className={cn(
                  'rounded-full px-2.5 py-1.5 text-center border truncate',
                  step.done
                    ? 'bg-[var(--status-positive-bg)] border-[var(--status-positive-border)] text-[var(--on-positive-soft)] font-semibold'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-secondary)]',
                )}
              >
                {step.label}
              </li>
            ))}
          </ol>

          <Card>
            <CardContent className="p-4 sm:p-5 grid gap-4 md:grid-cols-[1fr_1fr] items-start">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--ink-primary)]">
                  Step 1 · 10s Topic Prediction (before Play 1)
                </p>
                <Input
                  aria-label="10s topic prediction"
                  placeholder="Predict 1 point the speaker will argue..."
                  value={predictionText}
                  onChange={(e) => setPredictionText(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--ink-primary)]">
                  Step 3 · 30s Ungraded Spoken Gist Retell (between Plays 1 &amp; 2)
                </p>
                <AudioRecorder
                  promptKey={`retell-${clip.id}`}
                  maxSeconds={30}
                  compact
                  onComplete={() => setRetellCaptured(true)}
                />
              </div>
            </CardContent>
          </Card>

          <YouTubeClipPlayer
            videoId={clip.youtubeVideoId}
            title={clip.title}
            startSec={clip.startSec}
            endSec={clip.endSec}
            sourceDurationSec={clip.sourceDurationSec ?? null}
            defaultFullVideo={true}
            speakerLabel={clip.speakerLabel}
            accentRegion={clip.accentRegion}
            offlineMode={isOfflineMode}
            windowOverride={
              activeWindowIdx !== null && clip.reductionWindows?.[activeWindowIdx]
                ? {
                    startSec: clip.reductionWindows[activeWindowIdx].startSec,
                    endSec: clip.reductionWindows[activeWindowIdx].endSec,
                    label: clip.reductionWindows[activeWindowIdx].processLabel,
                  }
                : null
            }
            onVideoUnavailable={(badVideoId) => {
              if (!loadedVideoIdsRef.current.includes(badVideoId)) {
                loadedVideoIdsRef.current = [...loadedVideoIdsRef.current, badVideoId];
              }
              if (autoSkipCountRef.current < 3) {
                autoSkipCountRef.current += 1;
                setClipIdx((prev) => prev + 1);
              } else {
                setErrorMsg(
                  'This video blocked embedded playback. Click Try next clip for another video.',
                );
              }
            }}
          />

          <div className="grid gap-6 lg:grid-cols-[1.22fr_0.78fr] items-start">
            <Card className="min-w-0">
              <CardContent className="p-6 space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em]">
                    Implicit meaning check
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {questionSet.questions.length} checks from tone, pacing, and implication
                  </p>
                  <p
                    className={cn(
                      'font-mono-metric text-[11px] pt-0.5',
                      questionSet.modelUsed === 'deterministic-fallback'
                        ? 'text-[var(--on-warning-soft)] font-semibold'
                        : 'text-[var(--ink-tertiary)]',
                    )}
                  >
                    {questionSet.modelUsed === 'deterministic-fallback'
                      ? 'Fallback questions used while AI was temporarily busy — click Next clip or retry for video-specific AI questions'
                      : `Generated for this video's transcript · ${questionSet.modelUsed} · ${cacheHit ? 'Cached for this video' : 'Freshly generated'}`}
                  </p>
                </div>

                {questionSet.questions.map((q) => (
                  <fieldset key={q.id} className="space-y-2.5">
                    <legend className="text-sm font-semibold leading-snug text-[var(--ink-primary)]">
                      {q.prompt}
                    </legend>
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
                              'w-full text-left min-h-[48px] px-4 py-3 rounded-[var(--radius-control)] text-sm font-medium leading-snug cursor-pointer border transition-colors',
                              isCorrect
                                ? 'bg-[var(--status-positive-bg)] border-[var(--status-positive)] text-[var(--ink-primary)]'
                                : isWrong
                                  ? 'bg-[var(--status-danger-bg)] border-[var(--status-danger)] text-[var(--ink-primary)]'
                                  : selected
                                    ? 'bg-[var(--bg-inset)] border-[var(--ink-primary)] text-[var(--ink-primary)] font-semibold'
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
                    <div className="inline-flex p-1 rounded-full bg-[var(--bg-inset)]">
                      <button
                        type="button"
                        aria-pressed={summaryMode === 'written'}
                        onClick={() => setSummaryMode('written')}
                        className={cn(
                          'min-h-[32px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors',
                          summaryMode === 'written'
                            ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                            : 'text-[var(--ink-secondary)]',
                        )}
                      >
                        Written
                      </button>
                      <button
                        type="button"
                        aria-pressed={summaryMode === 'spoken'}
                        onClick={() => setSummaryMode('spoken')}
                        className={cn(
                          'inline-flex items-center gap-1 min-h-[32px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors',
                          summaryMode === 'spoken'
                            ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                            : 'text-[var(--ink-secondary)]',
                        )}
                      >
                        <Mic size={12} strokeWidth={2} aria-hidden="true" />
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
                  <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-full border border-[var(--status-positive-border)] bg-[var(--status-positive-bg)] text-[var(--on-positive-soft)]">
                    <span className="inline-flex items-center gap-2 text-sm font-mono-metric font-bold">
                      <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                      <span>Session score {summaryScore}/100</span>
                    </span>
                  </div>
                ) : (
                  <Button size="lg" className="w-full" onClick={() => void handleSubmit()}>
                    Submit answers &amp; reveal transcript
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Transcript Gate Card */}
            <Card className="min-w-0">
              <CardContent className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={submitted ? 'positive' : 'vermilion'}>
                    {submitted ? 'Transcript unlocked' : 'Transcript gate locked'}
                  </Badge>
                  {!submitted ? (
                    <span className="font-mono-metric text-[11px] text-[var(--ink-tertiary)]">
                      0% crutch
                    </span>
                  ) : null}
                </div>

                <h2 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em] leading-snug">
                  {submitted ? 'Speaker transcript' : 'Answer the implicit check first.'}
                </h2>

                {submitted && transcriptOpen ? (
                  <div className="surface-inset p-4 text-sm leading-relaxed space-y-2">
                    <p className="font-mono-metric text-[11px] font-medium text-[var(--ink-tertiary)]">
                      Source: {clip.transcriptSource}
                    </p>
                    <p className="text-[var(--ink-primary)]">{clip.transcriptText}</p>
                  </div>
                ) : (
                  <>
                    <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {submitted
                        ? 'Select Reveal transcript below to inspect the exact speaker wording and connected speech.'
                        : 'Listening without text trains your ear to parse natural pacing and dropped syllables before reading.'}
                    </p>
                    {!submitted ? (
                      <div
                        className="rounded-[14px] bg-[var(--bg-inset)] p-4 space-y-2.5"
                        aria-hidden="true"
                      >
                        <span className="block h-2 w-full rounded-full bg-[var(--border-strong)]/60" />
                        <span className="block h-2 w-5/6 rounded-full bg-[var(--border-strong)]/50" />
                        <span className="block h-2 w-4/6 rounded-full bg-[var(--border-strong)]/40" />
                      </div>
                    ) : null}
                  </>
                )}

                {submitted ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => setTranscriptOpen((prev) => !prev)}
                  >
                    <Eye size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{transcriptOpen ? 'Hide transcript' : 'Reveal transcript'}</span>
                  </Button>
                ) : null}

                {/* Step 6 — 3-8s Window on Speech Micro-Decoding (post-submission only) */}
                {submitted && clip.reductionWindows && clip.reductionWindows.length > 0 ? (
                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                    <div className="space-y-1">
                      <Badge variant="vermilion" className="text-[10px] font-mono-metric">
                        Step 6 · 3–8s Window on Speech
                      </Badge>
                      <p className="text-xs font-semibold text-[var(--ink-primary)]">
                        Blind micro-dictation on fast reductions
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {clip.reductionWindows.map((win, idx) => (
                        <Button
                          key={`${win.startSec}-${win.endSec}`}
                          variant={activeWindowIdx === idx ? 'default' : 'secondary'}
                          size="sm"
                          onClick={() => setActiveWindowIdx((prev) => (prev === idx ? null : idx))}
                        >
                          Loop {win.endSec - win.startSec}s window #{idx + 1}
                        </Button>
                      ))}
                    </div>
                    <Input
                      aria-label="Micro-dictation attempt"
                      placeholder="Type the exact words you heard in the fast snippet..."
                      value={dictationText}
                      onChange={(e) => setDictationText(e.target.value)}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setReductionRevealed((prev) => !prev)}
                    >
                      {reductionRevealed ? 'Hide reduction map' : 'Decode connected speech'}
                    </Button>
                    {reductionRevealed ? (
                      <ul className="space-y-2 text-xs">
                        {clip.reductionWindows.map((win, idx) => (
                          <li key={idx} className="surface-inset p-3 space-y-1">
                            <p className="font-mono-metric font-semibold text-[var(--on-vermilion-soft)]">
                              {win.processLabel} ({win.startSec}s–{win.endSec}s)
                            </p>
                            <p>
                              <strong>&ldquo;{win.writtenForm}&rdquo;</strong> →{' '}
                              <code className="font-mono-metric">{win.reducedHint}</code>
                            </p>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
