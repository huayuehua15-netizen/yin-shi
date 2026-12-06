import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * Optional HTTP Basic authentication.
 *
 * The demo ships with zero authentication because it is meant to run on
 * localhost. The moment the port is reachable from the internet, every call
 * transcript and every destructive endpoint is public — so a deployment can set
 * `CADENCE_AUTH_USER` + `CADENCE_AUTH_PASSWORD` and get a single shared gate
 * without adding a user database.
 */
export interface BasicAuthConfig {
  user: string;
  password: string;
}

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env): BasicAuthConfig | null {
  const user = env.CADENCE_AUTH_USER?.trim();
  const password = env.CADENCE_AUTH_PASSWORD ?? '';
  if (!user || !password) {
    return null;
  }
  return { user, password };
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Compares credentials in constant time. Both sides are hashed first so the
 * comparison never leaks the configured password length.
 */
export function isValidBasicAuth(header: string | undefined, config: BasicAuthConfig): boolean {
  if (!header || !header.startsWith('Basic ')) {
    return false;
  }
  let decoded: string;
  try {
    decoded = Buffer.from(header.slice('Basic '.length).trim(), 'base64').toString('utf8');
  } catch {
    return false;
  }
  const separator = decoded.indexOf(':');
  if (separator === -1) {
    return false;
  }
  const user = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);
  // Both comparisons always run: short-circuiting on the username would leak
  // whether the username was correct through response timing.
  const userMatches = timingSafeEqual(digest(user), digest(config.user));
  const passwordMatches = timingSafeEqual(digest(password), digest(config.password));
  return userMatches && passwordMatches;
}

export interface AuthMiddlewareOptions {
  /** Exact paths that stay public, e.g. a health probe for the platform. */
  exemptPaths?: string[];
}

export function createBasicAuthMiddleware(
  config: BasicAuthConfig,
  options: AuthMiddlewareOptions = {}
): (req: Request, res: Response, next: NextFunction) => void {
  const exempt = new Set(options.exemptPaths ?? []);
  return (req, res, next) => {
    if (exempt.has(req.path)) {
      next();
      return;
    }
    if (isValidBasicAuth(req.get('authorization'), config)) {
      next();
      return;
    }
    res.setHeader('WWW-Authenticate', 'Basic realm="Cadence", charset="UTF-8"');
    res.status(401).json({ error: 'Authentication required.' });
  };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * True when a state-changing request is coming from another site.
 *
 * `multipart/form-data` posts are "simple requests" — a browser sends them
 * cross-origin without a preflight, so without this check any page could POST a
 * transcription into the library. `Sec-Fetch-Site` is the primary signal;
 * `Origin` is the fallback for older browsers and non-fetch clients.
 */
export function isCrossSiteRequest(req: Request): boolean {
  if (SAFE_METHODS.has(req.method)) {
    return false;
  }
  const site = req.get('sec-fetch-site');
  if (site) {
    return site === 'cross-site';
  }
  const origin = req.get('origin');
  if (!origin) {
    return false;
  }
  const host = req.get('x-forwarded-host') ?? req.get('host');
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export function createCrossSiteGuard(): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    if (isCrossSiteRequest(req)) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    next();
  };
}
