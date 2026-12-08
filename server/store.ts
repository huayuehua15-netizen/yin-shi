import { createRequire } from 'node:module';
import path from 'node:path';
import type { SalesCallRecord } from '../src/types/call';
import { JsonFileStore } from './storage/jsonFileStore';
import { resolveDataDir, resolveStorePaths } from './storage/paths';
import type { Store } from './storage/types';
import type { SqliteStoreOptions } from './storage/sqliteStore';

const require = createRequire(import.meta.url);

export type { Store } from './storage/types';
export type { JsonFileStoreOptions } from './storage/jsonFileStore';
export { JsonFileStore } from './storage/jsonFileStore';
export type { SqliteStoreOptions } from './storage/sqliteStore';

export type StoreDriver = 'json' | 'sqlite';

export interface CreateStoreOptions {
  baseDir?: string;
  seed?: SalesCallRecord[];
  driver?: StoreDriver;
}

const stores = new Map<string, Store>();

/** `CADENCE_STORE=json` keeps the old file store; the default is SQLite. */
export function resolveStoreDriver(): StoreDriver {
  return process.env.CADENCE_STORE?.trim().toLowerCase() === 'json' ? 'json' : 'sqlite';
}

/**
 * One `Store` per resolved data directory.
 *
 * Reusing the instance keeps the SQLite connection (or the JSON mtime cache and
 * write queue) warm. Routes depend on this interface, not on the backing file.
 */
export function getStore(baseDir?: string): Store {
  const dataDir = resolveDataDir(baseDir);
  const driver = resolveStoreDriver();
  const key = `${driver}:${dataDir}`;
  const existing = stores.get(key);
  if (existing) {
    return existing;
  }
  const created = createStore({ baseDir: dataDir, driver });
  stores.set(key, created);
  return created;
}

/**
 * Builds a store that is *not* registered globally (tests, one-off scripts).
 *
 * SQLite is required lazily: `CADENCE_STORE=json` must still boot on a host
 * where the native module was never built (some serverless runtimes), which is
 * exactly the fallback that makes a one-click public demo possible.
 */
export function createStore(options: CreateStoreOptions = {}): Store {
  const driver = options.driver ?? resolveStoreDriver();
  if (driver === 'json') {
    return new JsonFileStore(options);
  }
  const { SqliteStore } = require('./storage/sqliteStore.ts') as {
    SqliteStore: new (options: SqliteStoreOptions) => Store;
  };
  return new SqliteStore(options);
}

/**
 * Function facade kept for callers that predate the interface. Every helper
 * resolves the same instance for a given directory, so behaviour is unchanged.
 */
export function readAllCalls(baseDir?: string): Promise<SalesCallRecord[]> {
  return getStore(baseDir).readAll();
}

export function writeAllCalls(calls: SalesCallRecord[], baseDir?: string): Promise<void> {
  return getStore(baseDir).writeAll(calls);
}

export function addCallRecord(
  newCall: SalesCallRecord,
  baseDir?: string
): Promise<SalesCallRecord[]> {
  return getStore(baseDir).add(newCall);
}

export function updateCallRecord(
  id: string,
  updater: (current: SalesCallRecord) => SalesCallRecord,
  baseDir?: string
): Promise<SalesCallRecord | null> {
  return getStore(baseDir).update(id, updater);
}

export function deleteCallRecord(id: string, baseDir?: string): Promise<SalesCallRecord[]> {
  return getStore(baseDir).delete(id);
}

export function saveAudioUpload(
  callId: string,
  originalFilename: string,
  buffer: Buffer,
  baseDir?: string
): Promise<string> {
  return getStore(baseDir).saveAudio(callId, originalFilename, buffer);
}

export function resolveSafeAudioPath(filename: string, baseDir?: string): string | null {
  const uploadsDir = resolveStorePaths(resolveDataDir(baseDir)).uploadsDir;
  const safeBase = path.basename(filename);
  if (!safeBase || safeBase !== filename) {
    return null;
  }
  const fullPath = path.resolve(uploadsDir, safeBase);
  if (!fullPath.startsWith(uploadsDir + path.sep)) {
    return null;
  }
  return fullPath;
}

/** Test helper: close every cached adapter so Windows can remove temp directories. */
export function closeAllStores(): void {
  for (const store of stores.values()) {
    store.close?.();
  }
  stores.clear();
}
