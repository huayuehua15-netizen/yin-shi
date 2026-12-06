import test from 'node:test';
import assert from 'node:assert/strict';
import { describeListenError, extractErrorDetails } from './errors';
import { ProviderError } from './analysis/http';

function errnoError(code: string): NodeJS.ErrnoException {
  const err = new Error(`listen ${code}`) as NodeJS.ErrnoException;
  err.code = code;
  return err;
}

test('describeListenError explains a taken port and suggests the next one', () => {
  const hint = describeListenError(errnoError('EADDRINUSE'), 3000);
  assert.ok(hint);
  assert.match(hint!, /Port 3000 is already in use/);
  assert.match(hint!, /PORT=3001 npm run dev/);
});

test('describeListenError explains the privileged-port case', () => {
  const hint = describeListenError(errnoError('EACCES'), 80);
  assert.ok(hint);
  assert.match(hint!, /requires elevated privileges/);
});

test('describeListenError stays out of the way for unrelated errors', () => {
  assert.equal(describeListenError(errnoError('ECONNREFUSED'), 3000), null);
});

test('describeListenError explains an unavailable bind address', () => {
  const hint = describeListenError(errnoError('EADDRNOTAVAIL'), 3100);
  assert.ok(hint);
  assert.match(hint!, /HOST/);
});

test('unknown failures return a generic 500 without leaking internals', () => {
  const error = new Error("ENOENT: no such file or directory, mkdir '/opt/bytefaas/data'");
  const details = extractErrorDetails(error);
  assert.equal(details.status, 500);
  assert.equal(details.expose, false);
  assert.doesNotMatch(details.message, /bytefaas|ENOENT|\/opt/);
});

test('deliberately exposed provider errors keep their safe message', () => {
  const details = extractErrorDetails(new ProviderError('LLM endpoint responded 401.', 502));
  assert.equal(details.status, 502);
  assert.equal(details.expose, true);
  assert.match(details.message, /401/);
});

test('timeouts map to 504 with an actionable message', () => {
  const error = new Error('The operation was aborted due to timeout');
  error.name = 'TimeoutError';
  const details = extractErrorDetails(error);
  assert.equal(details.status, 504);
  assert.equal(details.expose, true);
  assert.match(details.message, /upstream provider/i);
});

test('upload and body limits map to 413', () => {
  const multerError = Object.assign(new Error('File too large'), { code: 'LIMIT_FILE_SIZE' });
  assert.equal(extractErrorDetails(multerError).status, 413);
  assert.match(extractErrorDetails(multerError).message, /25 MB/);

  const bodyError = Object.assign(new Error('request entity too large'), {
    type: 'entity.too.large',
    status: 413,
  });
  assert.equal(extractErrorDetails(bodyError).status, 413);
});

test('malformed JSON maps to 400', () => {
  const error = Object.assign(new SyntaxError('Unexpected token'), {
    type: 'entity.parse.failed',
    status: 400,
  });
  const details = extractErrorDetails(error);
  assert.equal(details.status, 400);
  assert.equal(details.expose, true);
});
