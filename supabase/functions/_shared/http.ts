export class HttpError extends Error {
  public readonly status: number;
  public readonly publicCode: string;

  constructor(status: number, publicCode: string, message?: string) {
    super(message ?? publicCode);
    this.name = 'HttpError';
    this.status = status;
    this.publicCode = publicCode;
  }
}

export function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

export function errorResponse(err: unknown, corsHeaders: Record<string, string>): Response {
  if (err instanceof HttpError) {
    return jsonResponse(
      { error: err.publicCode, message: err.message },
      err.status,
      corsHeaders,
    );
  }
  return jsonResponse(
    { error: 'internal_error', message: 'Request could not be completed.' },
    500,
    corsHeaders,
  );
}

export async function readJsonWithLimit(req: Request, maxBytes = 64_000): Promise<unknown> {
  const contentLengthHeader = req.headers.get('Content-Length');
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new HttpError(413, 'payload_too_large', `Request exceeds ${maxBytes} byte limit.`);
    }
  }

  const rawText = await req.text();
  const actualBytes = new TextEncoder().encode(rawText).byteLength;
  if (actualBytes > maxBytes) {
    throw new HttpError(413, 'payload_too_large', `Request exceeds ${maxBytes} byte limit.`);
  }

  if (rawText.trim().length === 0) {
    throw new HttpError(400, 'empty_body', 'Request body must be valid JSON.');
  }

  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    throw new HttpError(400, 'invalid_json', 'Malformed JSON request body.');
  }
}
