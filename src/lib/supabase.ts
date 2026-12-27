import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getClientEnv } from '../config/env';

let cachedClient: SupabaseClient | null | undefined;

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }

  const env = getClientEnv();
  if (env.useMocks || !env.supabaseUrl || !env.supabasePublishableKey) {
    cachedClient = null;
    return null;
  }

  cachedClient = createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

export function isOfflineMockMode(): boolean {
  return getSupabaseClient() === null;
}

export function resetSupabaseClientForTests(): void {
  cachedClient = undefined;
}
