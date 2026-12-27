import { Mic, RotateCcw, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';

export interface RecordingCapture {
  blob: Blob | null;
  durationMs: number;
  responseLatencyMs: number;
  mimeType: string;
  usedFallbackMock: boolean;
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

const BAR_HEIGHTS = [30, 58, 86, 46, 78, 42, 68, 96, 56, 36, 74, 62, 88, 48, 64, 38];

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
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [promptKey]);

  const stopRecording = useCallback(() => {
    clearTimer();
    const durationMs = Math.max(250, Math.round(performance.now() - recordingStartRef.current));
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
          responseLatencyMs: latencyCapturedRef.current,
          mimeType,
          usedFallbackMock: false,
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
        recorder.start(250);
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
  const urgent = status === 'recording' && countdownSeconds !== undefined && remainingSec <= 5;

  const actionButton = (
    <>
      {status === 'idle' ? (
        <Button
          disabled={disabled}
          onClick={() => void startRecording()}
          className="w-full sm:w-auto shrink-0"
        >
          <Mic size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Start recording</span>
        </Button>
      ) : null}

      {status === 'recording' ? (
        <Button variant="destructive" onClick={stopRecording} className="w-full sm:w-auto shrink-0">
          <Square size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Stop &amp; analyze</span>
        </Button>
      ) : null}

      {status === 'done' ? (
        <Button variant="secondary" onClick={reset} className="w-full sm:w-auto shrink-0">
          <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Record again</span>
        </Button>
      ) : null}
    </>
  );

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--surface-shadow)] p-4 sm:px-5 sm:py-4 space-y-3">
      <div
        className={
          compact
            ? 'space-y-3'
            : 'flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4'
        }
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full transition-colors"
            style={{
              backgroundColor:
                status === 'recording'
                  ? urgent
                    ? 'var(--status-danger)'
                    : 'var(--status-warning)'
                  : status === 'done'
                    ? 'var(--accent)'
                    : 'var(--border-strong)',
            }}
            aria-hidden="true"
          />
          <span className="text-sm font-semibold whitespace-nowrap">
            {status === 'recording'
              ? 'Recording'
              : status === 'done'
                ? 'Capture complete'
                : 'Ready to record'}
          </span>
          {latencyMs !== null ? (
            <span className="font-mono-metric text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] whitespace-nowrap">
              Latency {(latencyMs / 1000).toFixed(2)}s
            </span>
          ) : null}
          <span
            aria-live="polite"
            className="font-mono-metric text-[11px] font-medium px-2.5 py-0.5 rounded-full border whitespace-nowrap"
            style={{
              backgroundColor: urgent ? 'var(--status-danger-bg)' : 'var(--status-warning-bg)',
              borderColor: urgent ? 'var(--status-danger-border)' : 'var(--status-warning-border)',
              color: urgent ? 'var(--on-danger-soft)' : 'var(--on-warning-soft)',
            }}
          >
            {countdownSeconds !== undefined
              ? `${remainingSec}s left`
              : `${elapsedSec}s / ${maxSeconds}s`}
          </span>
        </div>

        {/* Studio Waveform Strip */}
        <div
          className="h-10 flex items-center justify-center gap-[4px] px-2 lg:flex-1 lg:max-w-[260px]"
          aria-hidden="true"
        >
          {BAR_HEIGHTS.map((height, idx) => (
            <span
              key={idx}
              className={`w-[4px] rounded-full transition-all duration-150 ${status === 'recording' ? 'waveform-bar' : ''}`}
              style={{
                height:
                  status === 'recording'
                    ? `${height}%`
                    : status === 'done'
                      ? `${Math.max(24, Math.round(height * 0.72))}%`
                      : '24%',
                backgroundColor:
                  status === 'recording' || (status === 'done' && idx < 11)
                    ? 'var(--accent)'
                    : 'var(--border-strong)',
                animationDelay: `${idx * 60}ms`,
              }}
            />
          ))}
        </div>

        <div className="shrink-0">{actionButton}</div>
      </div>

      {usedMock ? (
        <p className="text-xs text-[var(--ink-tertiary)]">
          Microphone unavailable — using mock audio capture so you can test the full coaching flow.
        </p>
      ) : null}
    </div>
  );
}
