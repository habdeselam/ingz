const DEFAULT_LOCAL_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
];

export function parseAllowedOrigins(rawEnv?: string): string[] {
  const source = rawEnv?.trim();
  if (!source) {
    return DEFAULT_LOCAL_ORIGINS;
  }
  return source
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}

export function buildCorsHeaders(req: Request, allowedOriginsEnv?: string): Record<string, string> {
  const allowed = parseAllowedOrigins(
    allowedOriginsEnv ??
      (typeof Deno !== 'undefined' ? Deno.env.get('ALLOWED_ORIGINS') : undefined),
  );
  const requestOrigin = req.headers.get('Origin')?.trim() ?? '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    'Content-Type': 'application/json',
  };

  if (requestOrigin && allowed.includes(requestOrigin)) {
    headers['Access-Control-Allow-Origin'] = requestOrigin;
  }
  return headers;
}

export function handleOptions(req: Request, allowedOriginsEnv?: string): Response | null {
  if (req.method !== 'OPTIONS') {
    return null;
  }
  const headers = buildCorsHeaders(req, allowedOriginsEnv);
  return new Response(null, { status: 204, headers });
}
