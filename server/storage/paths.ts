import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Absolute locations a store implementation needs, resolved once per instance. */
export interface StorePaths {
  dataDir: string;
  callsFile: string;
  uploadsDir: string;
}

function isUsableDirectory(dir: string): boolean {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function fallbackDataDir(): string {
  return path.join(os.tmpdir(), 'cadence-data');
}

/** True when the directory lives on the OS temp volume, i.e. it will not survive a restart. */
export function isEphemeralDataDir(dir: string): boolean {
  const resolved = path.resolve(dir);
  const temp = path.resolve(os.tmpdir());
  return resolved === temp || resolved.startsWith(temp + path.sep);
}

/**
 * Data directory precedence: an explicit argument (tests, scripts), then
 * `CADENCE_DATA_DIR`, then `<cwd>/data` for a zero-configuration start.
 *
 * Serverless platforms mount the working directory read-only (for example
 * `/opt/bytefaas`), where `mkdir <cwd>/data` fails with ENOENT and every call
 * read returns 500. Rather than dying there, fall back to a writable temp
 * directory and say loudly that the data is ephemeral.
 */
export function resolveDataDir(baseDir?: string): string {
  if (baseDir) {
    return path.resolve(baseDir);
  }

  const configured = process.env.CADENCE_DATA_DIR?.trim();
  if (configured) {
    const resolved = path.resolve(configured);
    if (isUsableDirectory(resolved)) {
      return resolved;
    }
    return reportFallback(resolved);
  }

  const preferred = path.resolve(process.cwd(), 'data');
  if (isUsableDirectory(preferred)) {
    return preferred;
  }
  return reportFallback(preferred);
}

let warnedAboutFallback = false;

function reportFallback(unusable: string): string {
  const fallback = fallbackDataDir();
  if (!warnedAboutFallback) {
    warnedAboutFallback = true;
    console.warn(
      `[cadence] Data directory ${unusable} is not writable on this filesystem. ` +
        `Falling back to ${fallback} — records will be lost when the process restarts. ` +
        'Set CADENCE_DATA_DIR to a mounted persistent volume for durable storage.'
    );
  }
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

export function resolveStorePaths(dataDir: string): StorePaths {
  return {
    dataDir,
    callsFile: path.join(dataDir, 'calls.json'),
    uploadsDir: path.join(dataDir, 'uploads'),
  };
}
