import { EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildSubtitleFreeYouTubeEmbedUrl } from '../../services/youtubePipelineService';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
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

  return (
    <div className="space-y-3">
      <div className="rounded-[14px] overflow-hidden aspect-video relative border border-[var(--border-hairline)] bg-[var(--bg-elevated)] studio-grid-bg">
        {offlineMode ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3.5">
            <Badge variant="secondary" className="font-mono-metric text-[11px]">
              <EyeOff size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>Subtitles locked off · cc_load_policy=0</span>
            </Badge>
            <div className="space-y-1">
              <p className="text-base font-semibold tracking-[-0.015em]">{title}</p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Real human YouTube clip ({speakerLabel} · {accentRegion}) · {startSec}s–{endSec}s
              </p>
            </div>
            <p className="text-xs max-w-[44ch] text-[var(--ink-tertiary)]">
              Offline preview active. In live mode this loads the privacy-enhanced YouTube player
              with captions disabled by default.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <Button onClick={() => setSimPlaying((prev) => !prev)}>
                {simPlaying ? (
                  <Pause size={15} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Play size={15} strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{simPlaying ? 'Pause preview' : 'Play clip preview'}</span>
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setSimElapsed(0);
                  setSimPlaying(true);
                }}
              >
                <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Replay slice</span>
              </Button>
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
        <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
          <EyeOff size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>Subtitles hidden until submission</span>
        </span>
        <div className="flex items-center gap-3">
          <span className="text-[var(--ink-secondary)]">
            Slice {simElapsed}s / {durationSec}s
          </span>
          {!offlineMode ? (
            <button
              type="button"
              onClick={() => setEmbedKey((prev) => prev + 1)}
              className="underline cursor-pointer text-[var(--accent)]"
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
