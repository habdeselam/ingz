import { Pause, Play, Repeat } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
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
    <div className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1.5 flex flex-wrap items-center justify-between gap-2">
      <Button size="sm" onClick={() => void handleTogglePlay()} className="min-h-[36px]">
        {playing ? (
          <Pause size={13} strokeWidth={2.25} aria-hidden="true" />
        ) : (
          <Play size={13} strokeWidth={2.25} fill="currentColor" aria-hidden="true" />
        )}
        <span>{playing ? 'Pause' : 'Play rewrite'}</span>
      </Button>

      <div className="flex flex-wrap items-center gap-1 pr-1">
        <button
          type="button"
          aria-pressed={rate === 0.85}
          onClick={() => setRate(0.85)}
          className={cn(
            'min-h-[32px] px-3 rounded-full font-mono-metric text-[11px] font-semibold cursor-pointer transition-colors',
            rate === 0.85
              ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
          )}
        >
          0.85x Slow
        </button>
        <button
          type="button"
          aria-pressed={rate === 1}
          onClick={() => setRate(1)}
          className={cn(
            'min-h-[32px] px-3 rounded-full font-mono-metric text-[11px] font-semibold cursor-pointer transition-colors',
            rate === 1
              ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
          )}
        >
          1.0x Native
        </button>
        <button
          type="button"
          aria-pressed={loop}
          onClick={() => setLoop((prev) => !prev)}
          className={cn(
            'inline-flex items-center gap-1 min-h-[32px] px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-colors',
            loop
              ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
          )}
        >
          <Repeat size={12} strokeWidth={2} aria-hidden="true" />
          <span>Loop</span>
        </button>
      </div>
    </div>
  );
}
