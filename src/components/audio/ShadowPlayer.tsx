import { Pause, Play, Repeat } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

interface ShadowPlayerProps {
  text: string;
  synthesis: TTSSynthesisResult | null;
  onRequestSynthesize?: () => Promise<TTSSynthesisResult>;
}

export function ShadowPlayer({ text, synthesis, onRequestSynthesize }: ShadowPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<0.85 | 1>(1);
  const [loop, setLoop] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loopRef = useRef(loop);

  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      audioRef.current?.pause();
    };
  }, []);

  const stopPlayback = () => {
    audioRef.current?.pause();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  };

  const handleTogglePlay = async () => {
    if (playing) {
      stopPlayback();
      return;
    }

    const active = synthesis ?? (onRequestSynthesize ? await onRequestSynthesize() : null);
    if (active?.audioUrl) {
      const audio = new Audio(active.audioUrl);
      audio.playbackRate = rate;
      audio.loop = loop;
      audio.onended = () => setPlaying(false);
      audioRef.current = audio;
      setPlaying(true);
      await audio.play().catch(() => setPlaying(false));
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = rate;
      utter.onend = () => {
        if (loopRef.current) {
          window.speechSynthesis.speak(utter);
        } else {
          setPlaying(false);
        }
      };
      setPlaying(true);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
      return;
    }

    setPlaying(false);
  };

  return (
    <div className="surface-inset p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink-secondary)]">Shadow audio player</span>
        {synthesis ? (
          <Badge
            variant={synthesis.fromCache ? 'positive' : 'secondary'}
            className="font-mono-metric text-[11px]"
          >
            {synthesis.fromCache ? 'Cache hit' : 'Ready'} · {synthesis.cacheHash.slice(0, 8)}
          </Badge>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void handleTogglePlay()}>
          {playing ? (
            <Pause size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Play size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{playing ? 'Pause' : 'Play rewrite'}</span>
        </Button>

        <Button
          variant="secondary"
          aria-pressed={rate === 0.85}
          onClick={() => setRate((prev) => (prev === 1 ? 0.85 : 1))}
          className="font-mono-metric"
        >
          {rate === 0.85 ? '0.85x Slow' : '1.0x Native'}
        </Button>

        <Button
          variant="secondary"
          aria-pressed={loop}
          onClick={() => setLoop((prev) => !prev)}
          className={
            loop ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]' : undefined
          }
        >
          <Repeat size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Loop</span>
        </Button>
      </div>
    </div>
  );
}
