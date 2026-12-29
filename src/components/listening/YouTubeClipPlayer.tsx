import { EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { buildSubtitleFreeYouTubeEmbedUrl } from '../../services/youtubePipelineService';

interface YouTubeClipPlayerProps {
  videoId: string;
  title: string;
  startSec: number;
  endSec: number;
  sourceDurationSec?: number | null;
  defaultFullVideo?: boolean;
  speakerLabel: string;
  accentRegion: string;
  offlineMode?: boolean;
  windowOverride?: { startSec: number; endSec: number; label?: string } | null;
  onVideoUnavailable?: (videoId: string, errorCode: number) => void;
}

const YOUTUBE_UNAVAILABLE_ERROR_CODES = new Set([2, 5, 100, 101, 150]);
const ALLOWED_YOUTUBE_ORIGINS = new Set([
  'https://www.youtube-nocookie.com',
  'https://www.youtube.com',
]);

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function YouTubeClipPlayer({
  videoId,
  title,
  startSec,
  endSec,
  sourceDurationSec = null,
  defaultFullVideo = true,
  speakerLabel,
  accentRegion,
  offlineMode = true,
  windowOverride = null,
  onVideoUnavailable,
}: YouTubeClipPlayerProps) {
  const activeStart = windowOverride ? windowOverride.startSec : startSec;
  const activeEnd = windowOverride ? windowOverride.endSec : endSec;
  const sliceDurationSec = Math.max(1, activeEnd - activeStart);
  const canToggleSlice =
    !windowOverride && (!sourceDurationSec || sourceDurationSec > sliceDurationSec + 30);
  const initialFullVideo = defaultFullVideo && !windowOverride;
  const [embedKey, setEmbedKey] = useState(0);
  const [fullVideoMode, setFullVideoMode] = useState(initialFullVideo);
  const [simPlaying, setSimPlaying] = useState(false);
  const [simElapsed, setSimElapsed] = useState(0);
  const [iframePlaying, setIframePlaying] = useState(false);
  const [unavailableError, setUnavailableError] = useState<number | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const reportedVideoIdRef = useRef<string | null>(null);

  const useFullVideo = fullVideoMode && !windowOverride;
  const hasKnownFullDuration = Boolean(useFullVideo && sourceDurationSec);
  const durationSec =
    useFullVideo && sourceDurationSec
      ? Math.max(sliceDurationSec, sourceDurationSec)
      : sliceDurationSec;
  const embedUrl = buildSubtitleFreeYouTubeEmbedUrl(videoId, activeStart, activeEnd, undefined, {
    fullVideo: useFullVideo,
  });

  const postPlayerCommand = (func: 'playVideo' | 'pauseVideo' | 'seekTo', args: unknown[] = []) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        'https://www.youtube-nocookie.com',
      );
    } catch {
      // Ignore cross-origin postMessage restrictions.
    }
  };

  const handleSeekRelative = (deltaSec: number) => {
    const nextElapsed =
      useFullVideo && !sourceDurationSec
        ? Math.max(0, simElapsed + deltaSec)
        : Math.max(0, Math.min(durationSec, simElapsed + deltaSec));
    setSimElapsed(nextElapsed);
    if (!offlineMode) {
      const targetAbsolute = useFullVideo ? nextElapsed : activeStart + nextElapsed;
      postPlayerCommand('seekTo', [targetAbsolute, true]);
    }
  };

  const playbackResetKey = useFullVideo
    ? `${videoId}|full`
    : `${videoId}|${activeStart}|${activeEnd}`;

  useEffect(() => {
    setFullVideoMode(initialFullVideo);
    setUnavailableError(null);
    reportedVideoIdRef.current = null;
  }, [videoId, initialFullVideo]);

  useEffect(() => {
    setSimElapsed(0);
    setSimPlaying(false);
    setIframePlaying(false);
  }, [playbackResetKey]);

  useEffect(() => {
    if (offlineMode) return;
    const handleMessage = (event: MessageEvent) => {
      if (!ALLOWED_YOUTUBE_ORIGINS.has(event.origin)) return;
      let payload: unknown = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;
      const msg = payload as { event?: unknown; info?: unknown };
      let code: number | null = null;
      if (
        msg.event === 'onError' &&
        typeof msg.info === 'number' &&
        YOUTUBE_UNAVAILABLE_ERROR_CODES.has(msg.info)
      ) {
        code = msg.info;
      } else if (
        msg.event === 'infoDelivery' &&
        msg.info &&
        typeof msg.info === 'object' &&
        typeof (msg.info as { errorCode?: unknown }).errorCode === 'number'
      ) {
        const deliveryCode = (msg.info as { errorCode: number }).errorCode;
        if (YOUTUBE_UNAVAILABLE_ERROR_CODES.has(deliveryCode)) {
          code = deliveryCode;
        }
      }
      if (code === null || reportedVideoIdRef.current === videoId) return;
      reportedVideoIdRef.current = videoId;
      setUnavailableError(code);
      setIframePlaying(false);
      onVideoUnavailable?.(videoId, code);
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [offlineMode, videoId, onVideoUnavailable]);

  const isPlaying = offlineMode ? simPlaying : iframePlaying;

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setSimElapsed((prev) => {
        if (useFullVideo && !sourceDurationSec) {
          return prev + 1;
        }
        if (prev + 1 >= durationSec) {
          if (offlineMode) {
            setSimPlaying(false);
          } else {
            setIframePlaying(false);
          }
          return durationSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, durationSec, offlineMode, useFullVideo, sourceDurationSec]);

  const progressPct = Math.min(100, Math.round((simElapsed / durationSec) * 100));

  return (
    <div className="space-y-3">
      <div
        className={
          offlineMode
            ? 'media-monitor overflow-hidden min-h-[268px] sm:h-[360px] lg:h-[400px] relative flex flex-col justify-between bg-[var(--media-surface)]'
            : 'media-monitor overflow-hidden aspect-video relative flex flex-col justify-between bg-[var(--media-surface)]'
        }
      >
        {offlineMode ? (
          <>
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4">
              <span className="inline-flex items-center gap-1.5 font-mono-metric text-[10px] sm:text-[11px] font-medium text-[var(--media-ink)] bg-[var(--media-surface-elevated)] border border-[var(--media-border)] rounded-full px-3 py-1 whitespace-nowrap">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[#FF5232] shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {windowOverride?.label
                    ? `Window on Speech · ${windowOverride.label}`
                    : 'Subtitles locked off · cc_load_policy=0'}
                </span>
              </span>
              <span className="font-mono-metric text-[11px] font-medium text-[var(--media-ink-muted)] shrink-0">
                {formatClock(simElapsed)} / {formatClock(durationSec)}
              </span>
            </div>

            <div className="relative flex-1 flex flex-col items-center justify-center gap-5 px-5 py-3">
              {/* Architectural Acoustic Sine Wave */}
              <svg
                viewBox="0 0 560 72"
                className="w-full max-w-[520px] h-14 sm:h-16"
                aria-hidden="true"
              >
                <path
                  d="M0 36 C 46 6, 92 66, 140 36 S 234 6, 280 36 S 374 66, 420 36 S 514 6, 560 36"
                  fill="none"
                  stroke="rgba(248,249,251,0.22)"
                  strokeWidth="1.6"
                />
                <path
                  d="M0 36 C 46 62, 92 10, 140 36 S 234 62, 280 36 S 374 10, 420 36 S 514 62, 560 36"
                  fill="none"
                  stroke="#FF5232"
                  strokeWidth={simPlaying ? '2.6' : '2'}
                  strokeLinecap="round"
                  opacity={simPlaying ? '1' : '0.92'}
                />
              </svg>

              <button
                type="button"
                onClick={() => setSimPlaying((prev) => !prev)}
                aria-label={simPlaying ? 'Pause preview' : 'Play clip preview'}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 rounded-full bg-[#FF5232] hover:bg-[#FF6B4E] text-[#171C26] text-sm font-bold shadow-[0_12px_28px_-10px_rgba(255,82,50,0.6)] cursor-pointer transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {simPlaying ? (
                  <Pause size={16} strokeWidth={2.25} fill="currentColor" aria-hidden="true" />
                ) : (
                  <Play size={16} strokeWidth={2.25} fill="currentColor" aria-hidden="true" />
                )}
                <span>{simPlaying ? 'Pause clip' : 'Play clip (no subtitles)'}</span>
              </button>
            </div>

            <div className="relative z-10 px-4 py-3.5 sm:px-6 sm:py-4 space-y-2.5 bg-[var(--media-surface-elevated)]/75 border-t border-[var(--media-border)]">
              <div className="h-1 w-full rounded-full bg-[#45526E] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FF5232] transition-all duration-300"
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs sm:text-sm font-semibold text-[var(--media-ink)] leading-tight truncate">
                    {title}
                  </p>
                  <p className="font-mono-metric text-[11px] text-[var(--media-ink-muted)] truncate">
                    Speaker: {speakerLabel} · {accentRegion} ·{' '}
                    {useFullVideo
                      ? hasKnownFullDuration
                        ? `Full video (${Math.round(durationSec / 60)}m)`
                        : 'Full video'
                      : `${activeStart}s–${activeEnd}s`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSimElapsed(0);
                    setSimPlaying(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full border border-[var(--media-border)] bg-[var(--media-surface)] text-[11px] font-semibold text-[var(--media-ink)] hover:bg-[var(--obsidian-elevated)] cursor-pointer transition-colors shrink-0"
                >
                  <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
                  <span>Replay slice</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="relative w-full h-full">
            <iframe
              ref={iframeRef}
              key={embedKey}
              src={embedUrl}
              title={title}
              className="w-full h-full border-0"
              tabIndex={-1}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              onLoad={() => {
                try {
                  iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: 'listening', id: embedKey, channel: 'widget' }),
                    'https://www.youtube-nocookie.com',
                  );
                } catch {
                  // Ignore cross-origin postMessage restrictions.
                }
              }}
            />
            {unavailableError !== null ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[var(--media-surface)] px-6 text-center text-[var(--media-ink)]">
                <p className="text-sm font-semibold">
                  Video unavailable for embedded playback — loading an available clip...
                </p>
                <p className="font-mono-metric text-[11px] text-[var(--media-ink-muted)]">
                  YouTube error {unavailableError}
                </p>
              </div>
            ) : (
              /* Non-focusable click shield prevents toggling native YouTube CC during blind listens */
              <div
                className="absolute inset-0 z-10 bg-transparent"
                aria-hidden="true"
                onClick={() => {
                  if (iframePlaying) {
                    postPlayerCommand('pauseVideo');
                    setIframePlaying(false);
                  } else {
                    postPlayerCommand('playVideo');
                    setIframePlaying(true);
                  }
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Accessible Custom JS Playback Controls (never swallows keyboard focus) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-medium">
        <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
          <EyeOff size={13} strokeWidth={2} aria-hidden="true" />
          <span>Subtitles hidden until submission</span>
        </span>
        <div className="flex flex-wrap items-center gap-2 font-mono-metric">
          <span className="text-[var(--ink-tertiary)]">
            {useFullVideo
              ? hasKnownFullDuration
                ? `Full ${formatClock(simElapsed)} / ${formatClock(durationSec)}`
                : `Full ${formatClock(simElapsed)}`
              : `Slice ${formatClock(simElapsed)} / ${formatClock(durationSec)}`}
          </span>
          <button
            type="button"
            aria-label="Rewind 15 seconds"
            onClick={() => handleSeekRelative(-15)}
            className="font-semibold text-[var(--ink-primary)] underline underline-offset-2 cursor-pointer"
          >
            -15s
          </button>
          <button
            type="button"
            aria-label="Forward 15 seconds"
            onClick={() => handleSeekRelative(15)}
            className="font-semibold text-[var(--ink-primary)] underline underline-offset-2 cursor-pointer"
          >
            +15s
          </button>
          {canToggleSlice ? (
            <button
              type="button"
              onClick={() => {
                setFullVideoMode((prev) => !prev);
                setSimElapsed(0);
                setSimPlaying(false);
                setIframePlaying(false);
                setEmbedKey((prev) => prev + 1);
              }}
              className="font-semibold text-[var(--ink-primary)] underline underline-offset-2 cursor-pointer"
            >
              {fullVideoMode
                ? `Practice slice (${sliceDurationSec}s)`
                : sourceDurationSec
                  ? `Full video (${Math.round(sourceDurationSec / 60)}m)`
                  : 'Full video'}
            </button>
          ) : null}
          {!offlineMode ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (iframePlaying) {
                    postPlayerCommand('pauseVideo');
                    setIframePlaying(false);
                  } else {
                    postPlayerCommand('playVideo');
                    setIframePlaying(true);
                  }
                }}
                className="font-semibold text-[var(--ink-primary)] underline underline-offset-2 cursor-pointer"
              >
                {iframePlaying ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimElapsed(0);
                  postPlayerCommand('seekTo', [useFullVideo ? 0 : activeStart, true]);
                  postPlayerCommand('playVideo');
                  setIframePlaying(true);
                  setEmbedKey((prev) => prev + 1);
                }}
                className="font-semibold text-[var(--ink-primary)] underline underline-offset-2 cursor-pointer"
              >
                {useFullVideo ? 'Restart video' : 'Replay slice'}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
