import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import {
  createBasicAuthMiddleware,
  isCrossSiteRequest,
  isValidBasicAuth,
  readAuthConfig,
} from './auth';

function basic(credentials: string): string {
  return `Basic ${Buffer.from(credentials, 'utf8').toString('base64')}`;
}

function fakeRequest(method: string, headers: Record<string, string> = {}): Request {
  const lower = new Map(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  return {
    method,
    get: (name: string) => lower.get(name.toLowerCase()),
  } as unknown as Request;
}

test('readAuthConfig requires both a user and a password', () => {
  assert.equal(readAuthConfig({} as NodeJS.ProcessEnv), null);
  assert.equal(readAuthConfig({ CADENCE_AUTH_USER: 'demo' } as unknown as NodeJS.ProcessEnv), null);
  assert.equal(
    readAuthConfig({ CADENCE_AUTH_PASSWORD: 'secret' } as unknown as NodeJS.ProcessEnv),
    null
  );
  assert.deepEqual(
    readAuthConfig({
      CADENCE_AUTH_USER: '  demo  ',
      CADENCE_AUTH_PASSWORD: 'secret',
    } as unknown as NodeJS.ProcessEnv),
    { user: 'demo', password: 'secret' }
  );
});

test('isValidBasicAuth accepts only the configured credentials', () => {
  const config = { user: 'demo', password: 'p@ss:word' };
  assert.equal(isValidBasicAuth(basic('demo:p@ss:word'), config), true);
  assert.equal(isValidBasicAuth(basic('demo:wrong'), config), false);
  assert.equal(isValidBasicAuth(basic('other:p@ss:word'), config), false);
  assert.equal(isValidBasicAuth(undefined, config), false);
  assert.equal(isValidBasicAuth('', config), false);
  assert.equal(isValidBasicAuth('Bearer token', config), false);
  assert.equal(isValidBasicAuth(basic('no-colon'), config), false);
  assert.equal(isValidBasicAuth('Basic %%%not-base64%%%', config), false);
});

test('isCrossSiteRequest flags state-changing cross-site traffic only', () => {
  assert.equal(isCrossSiteRequest(fakeRequest('GET', { 'sec-fetch-site': 'cross-site' })), false);
  assert.equal(isCrossSiteRequest(fakeRequest('POST', { 'sec-fetch-site': 'cross-site' })), true);
  assert.equal(isCrossSiteRequest(fakeRequest('POST', { 'sec-fetch-site': 'same-origin' })), false);
  assert.equal(isCrossSiteRequest(fakeRequest('POST', { 'sec-fetch-site': 'none' })), false);
  assert.equal(isCrossSiteRequest(fakeRequest('POST', { origin: 'https://evil.example' })), true);
  assert.equal(
    isCrossSiteRequest(
      fakeRequest('POST', { origin: 'https://cadence.test', host: 'cadence.test' })
    ),
    false
  );
  assert.equal(isCrossSiteRequest(fakeRequest('POST', { origin: 'not a url' })), true);
  // curl and server-to-server calls carry neither header and must keep working.
  assert.equal(isCrossSiteRequest(fakeRequest('POST')), false);
});

test('the auth middleware challenges anonymous requests and exempts health', () => {
  const middleware = createBasicAuthMiddleware(
    { user: 'demo', password: 'secret' },
    { exemptPaths: ['/api/health'] }
  );
  const calls: Array<{ path: string; status?: number; headers: Record<string, string> }> = [];

  const run = (path: string, header?: string) => {
    const res = {
      statusCode: 200,
      headers: {} as Record<string, string>,
      setHeader(name: string, value: string) {
        this.headers[name] = value;
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json() {
        calls.push({ path, status: this.statusCode, headers: this.headers });
      },
    };
    const req = { path, get: () => header } as unknown as Request;
    let nextCalled = false;
    middleware(req, res as never, () => {
      nextCalled = true;
    });
    return { res, nextCalled };
  };

  const anonymous = run('/api/calls');
  assert.equal(anonymous.nextCalled, false);
  assert.equal(anonymous.res.statusCode, 401);
  assert.match(anonymous.res.headers['WWW-Authenticate'] ?? '', /Basic realm="Cadence"/);

  assert.equal(run('/api/calls', basic('demo:secret')).nextCalled, true);
  assert.equal(run('/api/health').nextCalled, true);
});
