import test from 'node:test';
import assert from 'node:assert/strict';
import type { Response } from 'express';
import { sendError } from './http';
import { ProviderError } from './analysis/http';

interface Captured {
  status?: number;
  body?: { error?: string };
  headersSent?: boolean;
}

function fakeResponse(captured: Captured): Response {
  return {
    headersSent: captured.headersSent ?? false,
    getHeader: () => 'req-test-1',
    status(code: number) {
      captured.status = code;
      return this;
    },
    json(payload: { error?: string }) {
      captured.body = payload;
    },
  } as unknown as Response;
}

test('sendError exposes client-safe messages', () => {
  const captured: Captured = {};
  sendError(fakeResponse(captured), new ProviderError('LLM endpoint responded 401.', 502));
  assert.equal(captured.status, 502);
  assert.equal(captured.body?.error, 'LLM endpoint responded 401.');
});

test('sendError hides internal messages and logs the stack', () => {
  const captured: Captured = {};
  const original = console.error;
  const logged: string[] = [];
  console.error = (...args: unknown[]) => {
    logged.push(args.map(String).join(' '));
  };
  try {
    sendError(
      fakeResponse(captured),
      new Error("ENOENT: no such file or directory, mkdir '/opt/bytefaas/data'")
    );
  } finally {
    console.error = original;
  }
  assert.equal(captured.status, 500);
  assert.doesNotMatch(captured.body?.error ?? '', /bytefaas|\/opt|ENOENT/);
  assert.match(captured.body?.error ?? '', /X-Request-Id/);
  assert.equal(logged.length, 1);
  assert.match(logged[0], /req-test-1/);
  assert.match(logged[0], /bytefaas/);
});

test('sendError does not write a second response', () => {
  const captured: Captured = { headersSent: true };
  sendError(fakeResponse(captured), new Error('late failure'));
  assert.equal(captured.status, undefined);
  assert.equal(captured.body, undefined);
});
