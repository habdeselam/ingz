import { Pause, Play, Repeat } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
import { cn } from '../../lib/utils';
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
    <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
      <Button size="sm" onClick={() => void handleTogglePlay()} className="min-h-[38px]">
        {playing ? (
          <Pause size={13} strokeWidth={2} aria-hidden="true" />
        ) : (
          <Play size={13} strokeWidth={2} aria-hidden="true" />
        )}
        <span>{playing ? 'Pause' : 'Play rewrite'}</span>
      </Button>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={rate === 0.85}
          onClick={() => setRate(0.85)}
          className={cn(
            'min-h-[34px] px-2.5 rounded-[var(--radius-thumb)] border font-mono-metric text-[11px] font-medium cursor-pointer transition-colors duration-100',
            rate === 0.85
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--on-accent-soft)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
          )}
        >
          0.85x Slow
        </button>
        <button
          type="button"
          aria-pressed={rate === 1}
          onClick={() => setRate(1)}
          className={cn(
            'min-h-[34px] px-2.5 rounded-[var(--radius-thumb)] border font-mono-metric text-[11px] font-medium cursor-pointer transition-colors duration-100',
            rate === 1
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--on-accent-soft)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
          )}
        >
          1.0x Native
        </button>
        <button
          type="button"
          aria-pressed={loop}
          onClick={() => setLoop((prev) => !prev)}
          className={cn(
            'inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-[var(--radius-thumb)] border text-[11px] font-medium cursor-pointer transition-colors duration-100',
            loop
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--on-accent-soft)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
          )}
        >
          <Repeat size={12} strokeWidth={1.75} aria-hidden="true" />
          <span>Loop</span>
        </button>
      </div>
    </div>
  );
}
