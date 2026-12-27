import { PAUSE_EVENT_THRESHOLD_MS } from '../domain/audio';
import type { PauseEvent } from '../domain/types';

export interface EnergyFrame {
  timeMs: number;
  rms: number;
}

export interface VadAnalysisResult {
  pauses: PauseEvent[];
  voiceOnsetMs: number | null;
  speakingDurationMs: number;
}

export interface VadTrackerHandle {
  stop: () => VadAnalysisResult;
  supported: boolean;
}

/**
 * Pure deterministic RMS-frame VAD detector (unit-testable in jsdom).
 * Identifies voice onset and silent gaps >= minPauseMs (default 250ms SLA consensus).
 */
export function analyzeEnergyFrames(
  frames: EnergyFrame[],
  options?: { rmsThreshold?: number; minPauseMs?: number },
): VadAnalysisResult {
  const rmsThreshold = options?.rmsThreshold ?? 0.018;
  const minPauseMs = options?.minPauseMs ?? PAUSE_EVENT_THRESHOLD_MS;

  if (frames.length === 0) {
    return { pauses: [], voiceOnsetMs: null, speakingDurationMs: 0 };
  }

  let voiceOnsetMs: number | null = null;
  let silenceStartMs: number | null = null;
  let speakingDurationMs = 0;
  const pauses: PauseEvent[] = [];

  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i];
    const dt = i > 0 ? Math.max(0, frame.timeMs - frames[i - 1].timeMs) : 0;
    const isSpeech = frame.rms >= rmsThreshold;

    if (isSpeech) {
      if (voiceOnsetMs === null) {
        voiceOnsetMs = Math.round(frame.timeMs);
      } else if (silenceStartMs !== null) {
        const gap = Math.round(frame.timeMs - silenceStartMs);
        if (gap >= minPauseMs) {
          pauses.push({
            startMs: Math.round(silenceStartMs),
            endMs: Math.round(frame.timeMs),
            durationMs: gap,
            beforeWord: '',
            afterWord: '',
            location: 'mid_clause',
            source: 'vad',
          });
        }
      }
      silenceStartMs = null;
      speakingDurationMs += dt;
    } else if (voiceOnsetMs !== null && silenceStartMs === null) {
      silenceStartMs = frame.timeMs;
    }
  }

  return {
    pauses,
    voiceOnsetMs,
    speakingDurationMs: Math.round(speakingDurationMs),
  };
}

/**
 * Browser-safe Web Audio API RMS Voice Activity Detector with iPhone 12 Safari guards.
 * Safely degrades to a no-op tracker when AudioContext / webkitAudioContext is unavailable
 * or blocked, and always disconnects nodes + closes AudioContext cleanly on stop.
 */
export function createWebAudioVadTracker(
  stream: MediaStream,
  options?: { rmsThreshold?: number; minPauseMs?: number; sampleIntervalMs?: number },
): VadTrackerHandle {
  const noOp: VadTrackerHandle = {
    supported: false,
    stop: () => ({ pauses: [], voiceOnsetMs: null, speakingDurationMs: 0 }),
  };

  if (typeof window === 'undefined') return noOp;

  const AudioCtxCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtxCtor) return noOp;

  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let pollId: number | null = null;
  const frames: EnergyFrame[] = [];
  const startTime = performance.now();
  let stopped = false;

  try {
    audioCtx = new AudioCtxCtor();
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      void audioCtx.resume().catch(() => {
        // iOS Safari may keep suspended until gesture completes.
      });
    }
    sourceNode = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    sourceNode.connect(analyser);

    const buffer = new Float32Array(analyser.fftSize);
    const intervalMs = options?.sampleIntervalMs ?? 40;

    pollId = window.setInterval(() => {
      if (stopped || !analyser) return;
      try {
        analyser.getFloatTimeDomainData(buffer);
        let sumSq = 0;
        for (let i = 0; i < buffer.length; i += 1) {
          sumSq += buffer[i] * buffer[i];
        }
        const rms = Math.sqrt(sumSq / buffer.length);
        frames.push({ timeMs: performance.now() - startTime, rms });
      } catch {
        // Ignore transient Safari read errors during backgrounding.
      }
    }, intervalMs);
  } catch {
    if (pollId !== null) window.clearInterval(pollId);
    try {
      sourceNode?.disconnect();
      analyser?.disconnect();
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => undefined);
      }
    } catch {
      // Safe teardown failure ignored.
    }
    return noOp;
  }

  return {
    supported: true,
    stop: () => {
      if (stopped) {
        return analyzeEnergyFrames(frames, options);
      }
      stopped = true;
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
      try {
        sourceNode?.disconnect();
        analyser?.disconnect();
        if (audioCtx && audioCtx.state !== 'closed') {
          void audioCtx.close().catch(() => undefined);
        }
      } catch {
        // Ignore AudioContext close errors on iOS Safari.
      }
      return analyzeEnergyFrames(frames, options);
    },
  };
}
