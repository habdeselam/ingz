import { Mic, RotateCcw, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { IOS_MEDIA_RECORDER_TIMESLICE_MS } from '../../domain/audio';
import type { PauseEvent } from '../../domain/types';
import { createWebAudioVadTracker, type VadTrackerHandle } from '../../lib/audioVad';
import { Button } from '../ui/button';

export interface RecordingCapture {
  blob: Blob | null;
  durationMs: number;
  responseLatencyMs: number;
  mimeType: string;
  usedFallbackMock: boolean;
  vadPauses?: PauseEvent[];
  voiceOnsetMs?: number | null;
}

interface AudioRecorderProps {
  maxSeconds?: number;
  countdownSeconds?: number;
  promptKey: string;
  disabled?: boolean;
  compact?: boolean;
  onComplete: (capture: RecordingCapture) => void;
}

function negotiateMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/mp4';
  }
  const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

const BAR_HEIGHTS = [24, 54, 78, 42, 88, 36, 68, 96, 52, 32, 74, 62, 90, 48, 64, 30];

export function AudioRecorder({
  maxSeconds = 60,
  countdownSeconds,
  promptKey,
  disabled = false,
  compact = false,
  onComplete,
}: AudioRecorderProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'done'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [usedMock, setUsedMock] = useState(false);

  const promptShownAtRef = useRef<number>(performance.now());
  const recordingStartRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const vadTrackerRef = useRef<VadTrackerHandle | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const latencyCapturedRef = useRef<number>(0);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    promptShownAtRef.current = performance.now();
    setStatus('idle');
    setElapsedSec(0);
    setLatencyMs(null);
    setUsedMock(false);
    latencyCapturedRef.current = 0;
    return () => {
      clearTimer();
      vadTrackerRef.current?.stop();
      vadTrackerRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [promptKey]);

  const stopRecording = useCallback(() => {
    clearTimer();
    const durationMs = Math.max(250, Math.round(performance.now() - recordingStartRef.current));
    const vadResult = vadTrackerRef.current?.stop() ?? {
      pauses: [],
      voiceOnsetMs: null,
      speakingDurationMs: 0,
    };
    vadTrackerRef.current = null;
    const recorder = mediaRecorderRef.current;

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/mp4';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        streamRef.current?.getTracks().forEach((track) => track.stop());
        setStatus('done');
        onComplete({
          blob,
          durationMs,
          responseLatencyMs: vadResult.voiceOnsetMs ?? latencyCapturedRef.current,
          mimeType,
          usedFallbackMock: false,
          vadPauses: vadResult.pauses,
          voiceOnsetMs: vadResult.voiceOnsetMs,
        });
      };
      recorder.stop();
      return;
    }

    setStatus('done');
    onComplete({
      blob: null,
      durationMs,
      responseLatencyMs: latencyCapturedRef.current,
      mimeType: 'audio/mp4',
      usedFallbackMock: true,
      vadPauses: [],
      voiceOnsetMs: latencyCapturedRef.current,
    });
  }, [onComplete]);

  const startRecording = async () => {
    if (disabled || status === 'recording') return;
    const measuredLatency = Math.max(120, Math.round(performance.now() - promptShownAtRef.current));
    latencyCapturedRef.current = measuredLatency;
    setLatencyMs(measuredLatency);
    recordingStartRef.current = performance.now();
    setElapsedSec(0);
    setStatus('recording');

    const limitSec = countdownSeconds ?? maxSeconds;
    timerRef.current = window.setInterval(() => {
      const secs = Math.floor((performance.now() - recordingStartRef.current) / 1000);
      setElapsedSec(secs);
      if (secs >= limitSec) {
        stopRecording();
      }
    }, 250);

    try {
      if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const mimeType = negotiateMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };
        mediaRecorderRef.current = recorder;
        vadTrackerRef.current = createWebAudioVadTracker(stream);
        // 1000ms timeslice stabilizes iOS Safari audio/mp4 chunking.
        recorder.start(IOS_MEDIA_RECORDER_TIMESLICE_MS);
        setUsedMock(false);
        return;
      }
    } catch {
      // Gracefully fall back to mock capture when mic permission is denied or unavailable.
    }
    setUsedMock(true);
  };

  const reset = () => {
    clearTimer();
    vadTrackerRef.current?.stop();
    vadTrackerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    mediaRecorderRef.current = null;
    promptShownAtRef.current = performance.now();
    latencyCapturedRef.current = 0;
    setStatus('idle');
    setElapsedSec(0);
    setLatencyMs(null);
    setUsedMock(false);
  };

  const limitSec = countdownSeconds ?? maxSeconds;
  const remainingSec = Math.max(0, limitSec - elapsedSec);
  const progressRatio = limitSec > 0 ? Math.min(1, elapsedSec / limitSec) : 0;
  const urgent = status === 'recording' && countdownSeconds !== undefined && remainingSec <= 5;
  const ringCircumference = 2 * Math.PI * 36;
  const ringOffset = ringCircumference * (1 - (status === 'idle' ? 0.14 : progressRatio));

  const actionButton = (
    <>
      {status === 'idle' ? (
        <Button
          variant="vermilion"
          disabled={disabled}
          onClick={() => void startRecording()}
          className="w-full sm:w-auto shrink-0"
        >
          <Mic size={15} strokeWidth={2.25} aria-hidden="true" />
          <span>Start recording</span>
        </Button>
      ) : null}

      {status === 'recording' ? (
        <Button variant="white" onClick={stopRecording} className="w-full sm:w-auto shrink-0">
          <Square size={14} strokeWidth={2.25} fill="currentColor" aria-hidden="true" />
          <span>Stop &amp; analyze</span>
        </Button>
      ) : null}

      {status === 'done' ? (
        <Button variant="dark" onClick={reset} className="w-full sm:w-auto shrink-0">
          <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
          <span>Record again</span>
        </Button>
      ) : null}
    </>
  );

  return (
    <div className="rounded-[24px] bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] border border-[var(--obsidian-border)] shadow-[var(--surface-shadow-lg)] p-5 sm:p-6 space-y-4">
      <div
        className={
          compact ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-[136px_1fr] gap-5 items-center'
        }
      >
        {!compact ? (
          <div className="flex flex-col items-center justify-center gap-1.5 lg:border-r lg:border-[var(--obsidian-border)] lg:pr-5">
            <svg viewBox="0 0 88 88" className="h-[84px] w-[84px]" aria-hidden="true">
              <circle cx="44" cy="44" r="36" fill="none" stroke="#45526E" strokeWidth="6" />
              <circle
                cx="44"
                cy="44"
                r="36"
                fill="none"
                stroke={status === 'done' ? '#34D399' : '#FF5232'}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 44 44)"
                style={{ transition: 'stroke-dashoffset 220ms linear' }}
              />
              <text
                x="44"
                y="49"
                textAnchor="middle"
                fill="#F8F9FB"
                fontSize="15"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {countdownSeconds !== undefined
                  ? `00:${String(remainingSec).padStart(2, '0')}`
                  : `00:${String(elapsedSec).padStart(2, '0')}`}
              </text>
            </svg>
            <span className="font-mono-metric text-[10px] text-[var(--obsidian-muted)]">
              {countdownSeconds !== undefined ? 'Countdown' : `Max ${maxSeconds}s`}
            </span>
          </div>
        ) : null}

        <div className="space-y-4 min-w-0">
          {/* Bold Vertical Hardware Waveform Track */}
          <div
            className="h-[68px] rounded-[16px] bg-[var(--obsidian-card)] border border-[var(--obsidian-border)] px-4 flex items-center justify-between gap-1.5 sm:gap-2"
            aria-hidden="true"
          >
            {BAR_HEIGHTS.map((height, idx) => {
              const vermilionBar = idx === 2 || idx === 4 || idx === 7 || idx === 11 || idx === 13;
              return (
                <span
                  key={idx}
                  className={`w-1 sm:w-1.5 rounded-full transition-all duration-150 ${status === 'recording' ? 'waveform-bar' : ''}`}
                  style={{
                    height:
                      status === 'recording'
                        ? `${Math.max(16, Math.round(height * 0.56))}px`
                        : status === 'done'
                          ? `${Math.max(12, Math.round(height * 0.44))}px`
                          : `${Math.max(10, Math.round(height * 0.34))}px`,
                    backgroundColor:
                      status === 'recording'
                        ? vermilionBar
                          ? '#FF5232'
                          : '#F8F9FB'
                        : status === 'done'
                          ? vermilionBar
                            ? '#34D399'
                            : '#B8C2D6'
                          : vermilionBar
                            ? '#FF5232'
                            : '#7B88A4',
                    animationDelay: `${idx * 55}ms`,
                  }}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${status === 'recording' ? 'rec-lamp-live' : ''}`}
                style={{
                  backgroundColor:
                    status === 'recording' ? '#FF5232' : status === 'done' ? '#34D399' : '#9AA4B8',
                }}
                aria-hidden="true"
              />
              <span className="font-mono-metric text-xs font-semibold text-[var(--obsidian-ink)] whitespace-nowrap">
                {status === 'recording'
                  ? 'REC live'
                  : status === 'done'
                    ? 'Capture complete'
                    : 'Ready to record'}
              </span>
              {latencyMs !== null ? (
                <span className="font-mono-metric text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--obsidian-elevated)] border border-[var(--obsidian-border)] text-[var(--obsidian-ink)] whitespace-nowrap">
                  Latency {(latencyMs / 1000).toFixed(2)}s
                </span>
              ) : null}
              <span
                aria-live="polite"
                className="font-mono-metric text-[11px] font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap"
                style={{
                  backgroundColor: urgent ? '#54262A' : 'var(--obsidian-elevated)',
                  color: urgent ? '#FCA5A5' : 'var(--obsidian-muted)',
                  border: urgent ? '1px solid #8A3A40' : '1px solid var(--obsidian-border)',
                }}
              >
                {countdownSeconds !== undefined
                  ? `${remainingSec}s left`
                  : `${elapsedSec}s / ${maxSeconds}s`}
              </span>
            </div>

            {actionButton}
          </div>
        </div>
      </div>

      {usedMock ? (
        <p className="text-xs text-[var(--obsidian-muted)]">
          Microphone unavailable — using mock audio capture so you can test the full coaching flow.
        </p>
      ) : null}
    </div>
  );
}
