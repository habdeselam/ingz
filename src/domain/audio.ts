/**
 * Shared audio timing contract between client STT adapters, Web Audio VAD, and Edge Functions.
 * Calibrated to the 250ms SLA pause consensus (replacing 800ms, which hid B1/B2 500-540ms pauses).
 * Mirrored in supabase/functions/stt-transcribe/index.ts.
 */
export const PAUSE_EVENT_THRESHOLD_MS = 250;

/**
 * iOS Safari audio/mp4 MediaRecorder stability timeslice (ms).
 */
export const IOS_MEDIA_RECORDER_TIMESLICE_MS = 1000;
