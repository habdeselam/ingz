import { getSupabaseClient } from './supabase';

export interface StoredRecordingResult {
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  offlineMock: boolean;
}

const EXTENSION_BY_MIME: Record<string, string> = {
  'audio/mp4': 'mp4',
  'audio/webm': 'webm',
  'audio/webm;codecs=opus': 'webm',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
};

/**
 * Uploads learner speech recordings strictly inside `{userId}/{attemptId}.{ext}`
 * to satisfy Supabase Storage RLS folder ownership policies.
 */
export async function uploadRecordingBlob(
  userId: string,
  attemptId: string,
  blob: Blob,
): Promise<StoredRecordingResult> {
  const mimeType = blob.type || 'audio/mp4';
  const ext = EXTENSION_BY_MIME[mimeType] ?? 'mp4';
  const storagePath = `${userId}/${attemptId}.${ext}`;
  const supabase = getSupabaseClient();

  if (!supabase) {
    return {
      storagePath: `mock-recordings/${storagePath}`,
      mimeType,
      sizeBytes: blob.size,
      offlineMock: true,
    };
  }

  const { error } = await supabase.storage.from('recordings').upload(storagePath, blob, {
    contentType: mimeType,
    upsert: true,
  });

  if (error) {
    throw new Error(`Failed to upload recording: ${error.message}`);
  }

  return {
    storagePath,
    mimeType,
    sizeBytes: blob.size,
    offlineMock: false,
  };
}
