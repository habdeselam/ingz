import { EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildSubtitleFreeYouTubeEmbedUrl } from '../../services/youtubePipelineService';
import { Progress } from '../ui/progress';

interface YouTubeClipPlayerProps {
  videoId: string;
  title: string;
  startSec: number;
  endSec: number;
  speakerLabel: string;
  accentRegion: string;
  offlineMode?: boolean;
}

const MONITOR_WAVE = [
  24, 42, 70, 34, 84, 96, 56, 74, 40, 90, 64, 30, 78, 92, 48, 66, 38, 86, 54, 28, 66, 46, 72, 34,
];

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
  speakerLabel,
  accentRegion,
  offlineMode = true,
}: YouTubeClipPlayerProps) {
  const durationSec = Math.max(1, endSec - startSec);
  const [embedKey, setEmbedKey] = useState(0);
  const [simPlaying, setSimPlaying] = useState(false);
  const [simElapsed, setSimElapsed] = useState(0);

  const embedUrl = buildSubtitleFreeYouTubeEmbedUrl(videoId, startSec, endSec);

  useEffect(() => {
    setSimElapsed(0);
    setSimPlaying(false);
  }, [videoId, startSec, endSec]);

  useEffect(() => {
    if (!simPlaying) return;
    const id = window.setInterval(() => {
      setSimElapsed((prev) => {
        if (prev + 1 >= durationSec) {
          setSimPlaying(false);
          return durationSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [simPlaying, durationSec]);

  const progressRatio = simElapsed / durationSec;

  return (
    <div className="space-y-3">
      <div
        className={
          offlineMode
            ? 'media-monitor overflow-hidden min-h-[264px] sm:min-h-0 sm:aspect-video relative flex flex-col justify-between'
            : 'media-monitor overflow-hidden aspect-video relative flex flex-col justify-between'
        }
        style={
          offlineMode
            ? {
                backgroundImage:
                  'radial-gradient(600px 260px at 50% 45%, rgba(37, 99, 235, 0.24), transparent 72%)',
              }
            : undefined
        }
      >
        {offlineMode ? (
          <>
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 sm:px-5 sm:py-4">
              <span className="inline-flex items-center gap-1.5 font-mono-metric text-[10px] sm:text-[11px] font-semibold text-white bg-white/10 backdrop-blur-md border border-white/15 rounded-full px-3 py-1 whitespace-nowrap">
                <EyeOff
                  size={12}
                  strokeWidth={2}
                  className="text-[#60a5fa] shrink-0"
                  aria-hidden="true"
                />
                <span>Subtitles locked off · cc_load_policy=0</span>
              </span>
              <span className="font-mono-metric text-[10px] sm:text-[11px] font-semibold text-slate-300 shrink-0">
                {formatClock(simElapsed)} / {formatClock(durationSec)}
              </span>
            </div>

            <div className="relative flex-1 flex flex-col items-center justify-center gap-3.5 sm:gap-5 px-4 py-2">
              <div
                className="flex items-center justify-center gap-[3px] sm:gap-[5px] h-11 sm:h-16 w-full max-w-[340px]"
                aria-hidden="true"
              >
                {MONITOR_WAVE.map((height, idx) => {
                  const activeBar = idx / MONITOR_WAVE.length <= Math.max(0.32, progressRatio);
                  return (
                    <span
                      key={idx}
                      className={`w-[3px] sm:w-[4px] rounded-full transition-colors ${simPlaying ? 'waveform-bar' : ''}`}
                      style={{
                        height: `${height}%`,
                        backgroundColor: activeBar ? '#60a5fa' : 'rgba(148, 163, 184, 0.28)',
                        animationDelay: `${idx * 45}ms`,
                      }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setSimPlaying((prev) => !prev)}
                aria-label={simPlaying ? 'Pause preview' : 'Play clip preview'}
                className="inline-flex items-center justify-center h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-[#2563eb] hover:bg-[#3b82f6] text-white shadow-[0_12px_30px_-8px_rgba(37,99,235,0.75)] cursor-pointer transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {simPlaying ? (
                  <Pause size={20} strokeWidth={2.25} fill="currentColor" aria-hidden="true" />
                ) : (
                  <Play
                    size={20}
                    strokeWidth={2.25}
                    fill="currentColor"
                    className="translate-x-[1px]"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>

            <div className="relative z-10 flex flex-wrap items-end justify-between gap-2 px-3.5 py-3 sm:px-5 sm:py-4 bg-gradient-to-t from-black/75 via-black/35 to-transparent">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-white leading-tight truncate">
                  {title}
                </p>
                <p className="text-[11px] font-medium text-slate-300 truncate">
                  {speakerLabel} · {accentRegion} · {startSec}s–{endSec}s
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSimElapsed(0);
                  setSimPlaying(true);
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-[11px] sm:text-xs font-semibold text-white hover:bg-white/20 cursor-pointer transition-colors shrink-0"
              >
                <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                <span>Replay slice</span>
              </button>
            </div>
          </>
        ) : (
          <iframe
            key={embedKey}
            src={embedUrl}
            title={title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-medium">
        <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
          <EyeOff size={13} strokeWidth={2} aria-hidden="true" />
          <span>Subtitles hidden until submission</span>
        </span>
        <div className="flex items-center gap-3 font-mono-metric">
          <span className="text-[var(--ink-tertiary)]">
            Slice {simElapsed}s / {durationSec}s
          </span>
          {!offlineMode ? (
            <button
              type="button"
              onClick={() => setEmbedKey((prev) => prev + 1)}
              className="font-semibold text-[var(--on-accent-soft)] underline underline-offset-2 cursor-pointer"
            >
              Replay slice
            </button>
          ) : null}
        </div>
      </div>

      {offlineMode ? (
        <Progress value={simElapsed} max={durationSec} aria-label="Clip preview progress" />
      ) : null}
    </div>
  );
}
