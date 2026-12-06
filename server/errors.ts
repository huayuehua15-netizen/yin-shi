/** Safe, client-facing description of a server failure. */
export interface ErrorDetails {
  status: number;
  message: string;
  /**
   * Whether `message` may be returned to the client. Internal failures keep
   * their real text in the server log only — a public deployment must never
   * leak file paths, upstream URLs, or provider response bodies.
   */
  expose: boolean;
}

const GENERIC_SERVER_ERROR =
  'Unexpected server error. Quote the X-Request-Id response header when reporting it.';

/**
 * Maps provider failures onto HTTP status codes so routes can stay small and
 * clients get actionable messages instead of a stack trace.
 */
export function extractErrorDetails(err: unknown): ErrorDetails {
  if (!(err instanceof Error)) {
    return { status: 500, message: GENERIC_SERVER_ERROR, expose: false };
  }

  const carrier = err as Error & {
    status?: unknown;
    statusCode?: unknown;
    type?: unknown;
    code?: unknown;
    expose?: unknown;
  };
  const rawStatus =
    typeof carrier.status === 'number'
      ? carrier.status
      : typeof carrier.statusCode === 'number'
        ? carrier.statusCode
        : null;

  // multer (file upload limits)
  if (carrier.code === 'LIMIT_FILE_SIZE') {
    return {
      status: 413,
      message: 'Audio file exceeds the 25 MB upload limit.',
      expose: true,
    };
  }
  if (typeof carrier.code === 'string' && carrier.code.startsWith('LIMIT_')) {
    return { status: 400, message: err.message, expose: true };
  }

  // body-parser / multer
  if (carrier.type === 'entity.too.large' || rawStatus === 413) {
    return {
      status: 413,
      message: 'Request body is too large. Audio uploads are capped at 25 MB.',
      expose: true,
    };
  }
  if (carrier.type === 'entity.parse.failed') {
    return { status: 400, message: 'Request body is not valid JSON.', expose: true };
  }

  if (err.name === 'TimeoutError' || err.name === 'AbortError' || /timed out/i.test(err.message)) {
    return {
      status: 504,
      message:
        'The upstream provider did not respond in time. Retry, or switch the analysis engine to Local.',
      expose: true,
    };
  }

  if (err.message.includes('GEMINI_API_KEY')) {
    return { status: 400, message: err.message, expose: true };
  }
  if (err.message.includes('PERMISSION_DENIED') || err.message.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.',
      expose: true,
    };
  }
  if (err.message.includes('RESOURCE_EXHAUSTED') || err.message.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please retry shortly.',
      expose: true,
    };
  }

  // Errors that were constructed with a client-safe message on purpose.
  if (carrier.expose === true) {
    return {
      status: rawStatus && rawStatus >= 400 ? rawStatus : 500,
      message: err.message,
      expose: true,
    };
  }

  if (rawStatus && rawStatus >= 400 && rawStatus < 500) {
    return { status: rawStatus, message: err.message, expose: true };
  }

  return { status: 500, message: GENERIC_SERVER_ERROR, expose: false };
}

/**
 * Turns the two failures a fresh `npm run dev` actually hits into something the
 * reader can act on, instead of a bare Node stack trace. Returns null for
 * errors that carry no useful hint.
 */
export function describeListenError(err: NodeJS.ErrnoException, port: number): string | null {
  if (err.code === 'EADDRINUSE') {
    return `Port ${port} is already in use — another project or an old dev server owns it. Start on another port instead, for example: PORT=${port + 1} npm run dev`;
  }
  if (err.code === 'EACCES') {
    return `Port ${port} requires elevated privileges. Pick a port above 1024 instead.`;
  }
  if (err.code === 'EADDRNOTAVAIL') {
    return `Address for port ${port} is not available on this host. Check the HOST env var, or leave it unset to bind all interfaces.`;
  }
  return null;
}
