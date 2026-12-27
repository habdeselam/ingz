import { EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildSubtitleFreeYouTubeEmbedUrl } from '../../services/youtubePipelineService';

interface YouTubeClipPlayerProps {
  videoId: string;
  title: string;
  startSec: number;
  endSec: number;
  speakerLabel: string;
  accentRegion: string;
  offlineMode?: boolean;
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

  const progressPct = Math.min(100, Math.round((simElapsed / durationSec) * 100));

  return (
    <div className="space-y-3">
      <div
        className="rounded-xl overflow-hidden aspect-video relative"
        style={{
          backgroundColor: 'var(--bg-inset)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {offlineMode ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono-metric"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <EyeOff size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>Subtitles locked off · cc_load_policy=0</span>
            </span>
            <div>
              <p className="text-base font-semibold tracking-tight">{title}</p>
              <p className="text-xs mt-1" style={{ color: 'var(--ink-secondary)' }}>
                Real human YouTube clip ({speakerLabel} · {accentRegion}) · {startSec}s–{endSec}s
              </p>
            </div>
            <p className="text-xs max-w-[44ch]" style={{ color: 'var(--ink-secondary)' }}>
              Offline preview active. In live mode this loads the privacy-enhanced YouTube player
              with captions disabled by default.
            </p>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => setSimPlaying((prev) => !prev)}
                className="btn-primary"
              >
                {simPlaying ? (
                  <Pause size={15} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Play size={15} strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{simPlaying ? 'Pause preview' : 'Play clip preview'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimElapsed(0);
                  setSimPlaying(true);
                }}
                className="btn-secondary"
              >
                <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Replay slice</span>
              </button>
            </div>
          </div>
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

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-metric">
        <span className="flex items-center gap-1.5" style={{ color: 'var(--ink-secondary)' }}>
          <EyeOff size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>Subtitles hidden until submission</span>
        </span>
        <div className="flex items-center gap-3">
          <span style={{ color: 'var(--ink-secondary)' }}>
            Slice {simElapsed}s / {durationSec}s
          </span>
          {!offlineMode ? (
            <button
              type="button"
              onClick={() => setEmbedKey((prev) => prev + 1)}
              className="underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Replay slice
            </button>
          ) : null}
        </div>
      </div>

      {offlineMode ? (
        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--bg-inset)' }}
          role="progressbar"
          aria-valuenow={simElapsed}
          aria-valuemin={0}
          aria-valuemax={durationSec}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
          />
        </div>
      ) : null}
    </div>
  );
}
