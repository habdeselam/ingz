export interface ClientEnv {
  supabaseUrl: string;
  supabasePublishableKey: string;
  useMocks: boolean;
  edgeFunctionBaseUrl: string;
}

export function getClientEnv(): ClientEnv {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const supabasePublishableKey =
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';
  const rawUseMocks = (import.meta.env.VITE_USE_MOCKS as string | undefined)?.trim().toLowerCase();
  const explicitMocks = rawUseMocks !== 'false';
  const configured = Boolean(supabaseUrl && supabasePublishableKey);
  const edgeFunctionBaseUrl =
    (import.meta.env.VITE_EDGE_FUNCTION_BASE_URL as string | undefined)?.trim() ||
    (supabaseUrl ? `${supabaseUrl.replace(/\/$/, '')}/functions/v1` : '');

  return {
    supabaseUrl,
    supabasePublishableKey,
    useMocks: explicitMocks || !configured,
    edgeFunctionBaseUrl,
  };
}
