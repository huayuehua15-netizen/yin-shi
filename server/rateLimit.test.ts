import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { createRateLimiter } from './rateLimit';

interface FakeResponse {
  statusCode: number;
  headers: Record<string, string>;
  body?: { error?: string };
  setHeader(name: string, value: string): void;
  status(code: number): FakeResponse;
  json(payload: { error?: string }): void;
}

function fakeResponse(): FakeResponse {
  const response: FakeResponse = {
    statusCode: 200,
    headers: {},
    setHeader(name, value) {
      response.headers[name] = value;
    },
    status(code) {
      response.statusCode = code;
      return response;
    },
    json(payload) {
      response.body = payload;
    },
  };
  return response;
}

function hit(
  middleware: ReturnType<typeof createRateLimiter>['middleware'],
  ip: string
): { blocked: boolean; response: FakeResponse } {
  const response = fakeResponse();
  let passedThrough = false;
  middleware({ ip } as Request, response as unknown as Response, () => {
    passedThrough = true;
  });
  return { blocked: !passedThrough, response };
}

test('the limiter allows `max` requests then answers 429', () => {
  const now = 1_000;
  const limiter = createRateLimiter({ max: 2, windowMs: 10_000, now: () => now });

  assert.equal(hit(limiter.middleware, '1.1.1.1').blocked, false);
  assert.equal(hit(limiter.middleware, '1.1.1.1').blocked, false);
  const third = hit(limiter.middleware, '1.1.1.1');
  assert.equal(third.blocked, true);
  assert.equal(third.response.statusCode, 429);
  assert.equal(third.response.headers['Retry-After'], '10');
  assert.match(third.response.body?.error ?? '', /Too many requests/);
});

test('buckets are per client and reset when the window elapses', () => {
  let now = 0;
  const limiter = createRateLimiter({ max: 1, windowMs: 5_000, now: () => now });
  assert.equal(hit(limiter.middleware, 'a').blocked, false);
  assert.equal(hit(limiter.middleware, 'b').blocked, false);
  assert.equal(hit(limiter.middleware, 'a').blocked, true);

  now += 5_001;
  assert.equal(hit(limiter.middleware, 'a').blocked, false);
});

test('max=0 disables the limiter entirely', () => {
  const limiter = createRateLimiter({ max: 0 });
  for (let index = 0; index < 100; index += 1) {
    assert.equal(hit(limiter.middleware, 'same').blocked, false);
  }
});

test('reset clears every bucket', () => {
  const limiter = createRateLimiter({ max: 1, windowMs: 60_000 });
  assert.equal(hit(limiter.middleware, 'a').blocked, false);
  assert.equal(hit(limiter.middleware, 'a').blocked, true);
  limiter.reset();
  assert.equal(hit(limiter.middleware, 'a').blocked, false);
});
