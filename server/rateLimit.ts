import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  /** Window length in milliseconds. */
  windowMs?: number;
  /** Allowed requests per window. `0` disables the limiter entirely. */
  max?: number;
  /** Injectable clock so tests do not sleep. */
  now?: () => number;
  /** Injectable key so tests do not need real sockets. */
  key?: (req: Request) => string;
}

export interface RateLimiter {
  middleware: (req: Request, res: Response, next: NextFunction) => void;
  reset: () => void;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window, in-memory rate limit for the endpoints that spend upstream
 * tokens. It is deliberately process-local: the demo runs as a single Node
 * process, and a shared store would be over-engineering at this size.
 */
export function createRateLimiter(options: RateLimitOptions = {}): RateLimiter {
  // Env vars arrive as strings: `Number('abc')` is NaN, and a NaN window would
  // silently turn the limiter into a no-op. Fall back to the documented default.
  const rawWindow = options.windowMs;
  const windowMs =
    typeof rawWindow === 'number' && Number.isFinite(rawWindow) && rawWindow > 0
      ? Math.floor(rawWindow)
      : 60_000;
  const rawMax = options.max;
  const max = typeof rawMax === 'number' && Number.isFinite(rawMax) ? Math.floor(rawMax) : 30;
  const now = options.now ?? Date.now;
  const buckets = new Map<string, Bucket>();

  const keyOf = options.key ?? ((req: Request) => req.ip || req.socket?.remoteAddress || 'unknown');

  const sweep = (currentTime: number) => {
    if (buckets.size < 2000) return;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= currentTime) buckets.delete(key);
    }
  };

  return {
    middleware: (req, res, next) => {
      if (max <= 0) {
        next();
        return;
      }
      const currentTime = now();
      sweep(currentTime);
      const key = keyOf(req);
      const existing = buckets.get(key);
      const bucket =
        existing && existing.resetAt > currentTime
          ? existing
          : { count: 0, resetAt: currentTime + windowMs };

      bucket.count += 1;
      buckets.set(key, bucket);

      if (bucket.count > max) {
        const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - currentTime) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: `Too many requests. Retry in ${retryAfterSec}s or configure CADENCE_RATE_LIMIT_MAX.`,
        });
        return;
      }
      next();
    },
    reset: () => buckets.clear(),
  };
}
