import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { HttpError } from './http.ts';

export interface AuthenticatedContext {
  user: User;
  supabase: SupabaseClient;
  token: string;
}

/**
 * Verifies the caller's JWT using a scoped anon client (SUPABASE_URL + SUPABASE_ANON_KEY)
 * and `supabase.auth.getUser(token)`. Never uses elevated service privileges for identity checks.
 */
export async function requireAuthenticatedUser(req: Request): Promise<AuthenticatedContext> {
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new HttpError(401, 'unauthorized', 'Missing Bearer authorization token.');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new HttpError(401, 'unauthorized', 'Empty Bearer authorization token.');
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new HttpError(503, 'auth_not_configured', 'Supabase auth environment not configured.');
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new HttpError(401, 'unauthorized', 'Invalid or expired access token.');
  }

  return { user: data.user, supabase, token };
}
