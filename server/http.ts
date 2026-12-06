import type { Response } from 'express';
import { extractErrorDetails } from './errors';

/**
 * Single place that turns a thrown value into an HTTP response.
 *
 * 4xx errors are explained to the client; 5xx errors return a generic message
 * and are logged with the request id, so an operator can find the stack without
 * exposing internals on a public deployment.
 */
export function sendError(res: Response, err: unknown): void {
  const details = extractErrorDetails(err);
  if (!details.expose) {
    const requestId = res.getHeader('X-Request-Id');
    const stack = err instanceof Error ? (err.stack ?? err.message) : String(err);
    console.error(`[cadence] ${String(requestId ?? '-')} ${stack}`);
  }
  if (res.headersSent) {
    return;
  }
  res.status(details.status).json({ error: details.message });
}
