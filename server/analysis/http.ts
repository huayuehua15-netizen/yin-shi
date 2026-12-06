/**
 * Hard limits on calls to the configured LLM / transcription provider.
 *
 * Without a timeout a hung upstream keeps a request (and its socket) open
 * forever, which turns a public deployment into a trivial denial-of-service
 * amplifier. `CADENCE_PROVIDER_TIMEOUT_MS` overrides the default.
 */
const DEFAULT_TIMEOUT_MS = 120_000;

export function providerTimeoutMs(): number {
  const raw = Number(process.env.CADENCE_PROVIDER_TIMEOUT_MS);
  return Number.isFinite(raw) && raw >= 1000 ? Math.round(raw) : DEFAULT_TIMEOUT_MS;
}

/** An error whose message is safe to show to the client. */
export class ProviderError extends Error {
  readonly status: number;
  readonly expose = true;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

export async function fetchProvider(
  url: string,
  init: RequestInit,
  label: string
): Promise<Response> {
  const timeoutMs = providerTimeoutMs();
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new ProviderError(
        `${label} did not respond within ${Math.round(timeoutMs / 1000)}s.`,
        504
      );
    }
    throw new ProviderError(
      `${label} is unreachable. Check LLM_BASE_URL / WHISPER_BASE_URL and outbound network access.`,
      502
    );
  }
}

/**
 * Consumes an error response: the body goes to the server log (truncated), the
 * client only learns the status and which configuration knob to check.
 */
export async function failForStatus(response: Response, label: string): Promise<never> {
  const body = await response.text().catch(() => '');
  console.error(`[cadence] ${label} responded ${response.status}: ${body.slice(0, 500)}`);
  const hint =
    response.status === 401 || response.status === 403
      ? ' Check the configured API key.'
      : response.status === 404
        ? ' Check the base URL and model name.'
        : '';
  throw new ProviderError(`${label} responded ${response.status}.${hint}`, 502);
}
