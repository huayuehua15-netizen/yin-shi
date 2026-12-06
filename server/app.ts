import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { APP_VERSION, getProviderCapabilities, MAX_UPLOAD_BYTES } from './config';
import { createBasicAuthMiddleware, createCrossSiteGuard, readAuthConfig } from './auth';
import { createRateLimiter } from './rateLimit';
import { sendError } from './http';
import { isEphemeralDataDir, resolveDataDir } from './storage/paths';
import { resolveStoreDriver } from './store';
import { registerCallRoutes } from './routes/calls';
import { registerTranscribeRoute } from './routes/transcribe';
import { registerAnalyzeCallRoute } from './routes/analyzeCall';
import { registerCoachChatRoute } from './routes/coachChat';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

/** 25 MB of audio becomes ~33.4 MB of base64, so the JSON limit has to be higher. */
const JSON_BODY_LIMIT = '36mb';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
].join('; ');

/**
 * Builds the Express application: observability headers, the optional auth
 * gate, JSON API, then the SPA (Vite middleware in dev, static build in
 * production). The HTTP listener and shutdown handling live in the entry point
 * so the app stays testable.
 */
export async function createApp(): Promise<Express> {
  const app = express();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES },
  });
  const dataDir = resolveDataDir();
  const auth = readAuthConfig();
  const isProduction = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  if (process.env.CADENCE_TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  app.use((req, res, next) => {
    const requestId = req.get('x-request-id') || randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
    if (isProduction) {
      res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    }
    next();
  });

  // Structured request log with latency, excluding routine asset traffic.
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api')) {
      next();
      return;
    }
    const startedAt = performance.now();
    res.on('finish', () => {
      const elapsedMs = Math.round(performance.now() - startedAt);
      const line = `${req.method} ${req.originalUrl} ${res.statusCode} ${elapsedMs}ms`;
      if (res.statusCode >= 500) {
        console.error(line);
      } else {
        console.info(line);
      }
    });
    next();
  });

  // Optional shared-password gate. Kept in front of the body parser so an
  // unauthenticated upload is rejected before it is buffered.
  if (auth) {
    app.use(createBasicAuthMiddleware(auth, { exemptPaths: ['/api/health'] }));
  }

  // State-changing API calls must come from this origin: a cross-site
  // multipart POST would otherwise be a valid "simple request".
  app.use('/api', createCrossSiteGuard());

  // API responses are dynamic; never let intermediaries cache them.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      version: APP_VERSION,
      provider: getProviderCapabilities().llmProvider,
      authEnabled: Boolean(auth),
      storage: {
        driver: resolveStoreDriver(),
        ephemeral: isEphemeralDataDir(dataDir),
      },
    });
  });

  app.get('/api/capabilities', (_req, res) => {
    res.json(getProviderCapabilities());
  });

  // Only the endpoints that spend upstream tokens are throttled.
  const expensiveLimiter = createRateLimiter({
    max: Number(process.env.CADENCE_RATE_LIMIT_MAX ?? 30),
    windowMs: Number(process.env.CADENCE_RATE_LIMIT_WINDOW_MS ?? 60_000),
  });
  app.use('/api/analyze-call', expensiveLimiter.middleware);
  app.use('/api/transcribe', expensiveLimiter.middleware);
  app.use('/api/coach-chat', expensiveLimiter.middleware);

  registerCallRoutes(app);
  registerTranscribeRoute(app, upload);
  registerAnalyzeCallRoute(app, upload);
  registerCoachChatRoute(app);

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    sendError(res, err);
  });

  // Unknown API routes must return JSON instead of the SPA fallback.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(moduleDir, '..', 'dist');
    // Hashed build assets are safe to cache for a year.
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), { immutable: true, maxAge: '1y' })
    );
    app.use(express.static(distPath, { index: false }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}
