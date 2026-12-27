import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { HttpError } from './http.ts';

/**
 * Server-only privileged client strictly for writing shared cache tables and
 * storage buckets (`tts-cache`, `listening_clips`, `listening_questions`).
 * NEVER use this client for authenticating callers or checking user identity.
 */
export function createServiceWriteClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    throw new HttpError(503, 'service_unavailable', 'Server write credentials not configured.');
  }
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
