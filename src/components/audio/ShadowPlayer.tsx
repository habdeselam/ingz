import { EyeOff, Pause, Play, Repeat } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import type { TTSSynthesisResult } from '../../services/adapters/ttsAdapter';
import { Button } from '../ui/button';

export type ShadowVoicePreset = {
  id: string;
  label: string;
};

const VOICE_PRESETS: readonly ShadowVoicePreset[] = [
  { id: 'alloy', label: 'US' },
  { id: 'fable', label: 'UK' },
  { id: 'onyx', label: 'AU' },
];

interface ShadowPlayerProps {
  text: string;
  synthesis: TTSSynthesisResult | null;
  onRequestSynthesize?: (voiceId?: string) => Promise<TTSSynthesisResult>;
  onBlindModeChange?: (blind: boolean) => void;
}

export function ShadowPlayer({
  text,
  synthesis,
  onRequestSynthesize,
  onBlindModeChange,
}: ShadowPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<0.85 | 1>(1);
  const [loop, setLoop] = useState(false);
  const [stage, setStage] = useState<'read' | 'blind'>('read');
  const [voiceId, setVoiceId] = useState<string>('alloy');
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

  const handleStageSwitch = (next: 'read' | 'blind') => {
    setStage(next);
    if (next === 'blind') {
      setRate(1);
    }
    onBlindModeChange?.(next === 'blind');
  };

  const handleTogglePlay = async () => {
    if (playing) {
      stopPlayback();
      return;
    }

    const active = synthesis ?? (onRequestSynthesize ? await onRequestSynthesize(voiceId) : null);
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
      utter.lang = voiceId === 'fable' ? 'en-GB' : voiceId === 'onyx' ? 'en-AU' : 'en-US';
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
    <div className="space-y-2.5">
      {/* 2-Stage Shadowing Ladder (Read-Shadow -> Blind Prosodic Shadow) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Shadowing stage"
          className="inline-flex p-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-hairline)]"
        >
          <button
            type="button"
            aria-pressed={stage === 'read'}
            onClick={() => handleStageSwitch('read')}
            className={cn(
              'min-h-[30px] px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-colors',
              stage === 'read'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
            )}
          >
            Stage 1 · Read-Shadow
          </button>
          <button
            type="button"
            aria-pressed={stage === 'blind'}
            onClick={() => handleStageSwitch('blind')}
            className={cn(
              'inline-flex items-center gap-1 min-h-[30px] px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-colors',
              stage === 'blind'
                ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
            )}
          >
            <EyeOff size={11} strokeWidth={2} aria-hidden="true" />
            <span>Stage 2 · Blind Shadow</span>
          </button>
        </div>

        <div role="group" aria-label="Shadow voice accent" className="inline-flex gap-1">
          {VOICE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={voiceId === preset.id}
              onClick={() => {
                setVoiceId(preset.id);
                if (onRequestSynthesize) {
                  void onRequestSynthesize(preset.id);
                }
              }}
              className={cn(
                'min-h-[28px] px-2.5 rounded-full font-mono-metric text-[10px] font-semibold border cursor-pointer transition-colors',
                voiceId === preset.id
                  ? 'border-[var(--ink-primary)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                  : 'border-[var(--border-hairline)] text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)]',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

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
    </div>
  );
}
