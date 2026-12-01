import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createMonitoring, scrubEvent, monitoring } from '../src/monitoring.js';

function fakeSentry() {
  const scope = { setTag: mock.fn(), setUser: mock.fn() };
  return {
    init: mock.fn(),
    captureException: mock.fn(),
    flush: mock.fn(async () => true),
    withScope: mock.fn((callback) => callback(scope)),
    scope,
  };
}

describe('monitoring without a DSN', () => {
  it('stays disabled and never calls Sentry', async () => {
    const sentry = fakeSentry();
    const m = createMonitoring(sentry);

    assert.equal(m.init({ dsn: '' }), false);
    m.captureError(new Error('boom'), { id: 'r1' });
    await m.flush(100);

    assert.equal(sentry.init.mock.callCount(), 0);
    assert.equal(sentry.captureException.mock.callCount(), 0);
    assert.equal(sentry.flush.mock.callCount(), 0);
  });

  it('the shared instance is safe to call before init', async () => {
    monitoring.captureError(new Error('boom'), {});
    assert.equal(await monitoring.flush(100), true);
  });
});

describe('monitoring with a DSN', () => {
  const settings = {
    dsn: 'https://abc123@o0.ingest.sentry.io/1',
    environment: 'production',
    release: 'abc',
  };

  it('initialises Sentry with privacy-safe options', () => {
    const sentry = fakeSentry();
    const m = createMonitoring(sentry);

    assert.equal(m.init(settings), true);

    const options = sentry.init.mock.calls[0].arguments[0];
    assert.equal(options.dsn, settings.dsn);
    assert.equal(options.environment, 'production');
    assert.equal(options.release, 'abc');
    assert.equal(options.sendDefaultPii, false);
    assert.equal(options.tracesSampleRate, 0);
    assert.equal(options.beforeSend, scrubEvent);
  });

  it('captures the error with the request id and user id', () => {
    const sentry = fakeSentry();
    const m = createMonitoring(sentry);
    m.init(settings);
    const err = new Error('boom');

    m.captureError(err, { id: 'req-1', user: { id: 7, email: 'a@b.c' } });

    assert.equal(sentry.captureException.mock.callCount(), 1);
    assert.equal(sentry.captureException.mock.calls[0].arguments[0], err);
    assert.deepEqual(sentry.scope.setTag.mock.calls[0].arguments, ['request_id', 'req-1']);
    assert.deepEqual(sentry.scope.setUser.mock.calls[0].arguments, [{ id: '7' }]);
  });

  it('captures without a request', () => {
    const sentry = fakeSentry();
    const m = createMonitoring(sentry);
    m.init(settings);

    m.captureError(new Error('boom'));

    assert.equal(sentry.captureException.mock.callCount(), 1);
    assert.equal(sentry.scope.setTag.mock.callCount(), 0);
  });

  it('flushes with the given timeout', async () => {
    const sentry = fakeSentry();
    const m = createMonitoring(sentry);
    m.init(settings);

    await m.flush(2000);

    assert.deepEqual(sentry.flush.mock.calls[0].arguments, [2000]);
  });

  it('throttles repeated captures that share a key', () => {
    const sentry = fakeSentry();
    let now = 1_000;
    const m = createMonitoring(sentry, { now: () => now });
    m.init(settings);

    m.captureError(new Error('db down'), undefined, { throttleKey: 'health', throttleMs: 60_000 });
    now += 30_000;
    m.captureError(new Error('db down'), undefined, { throttleKey: 'health', throttleMs: 60_000 });
    assert.equal(sentry.captureException.mock.callCount(), 1);

    now += 31_000;
    m.captureError(new Error('db down'), undefined, { throttleKey: 'health', throttleMs: 60_000 });
    assert.equal(sentry.captureException.mock.callCount(), 2);
  });
});

describe('scrubEvent', () => {
  it('removes request bodies, cookies, query strings and sensitive headers', () => {
    const event = {
      message: 'x',
      request: {
        url: 'https://api.example/api/auth/login?email=a@b.c',
        query_string: 'email=a@b.c',
        data: { email: 'a@b.c', password: 'secret' },
        cookies: { session: 'abc' },
        headers: {
          authorization: 'Bearer abc',
          Cookie: 'session=abc',
          'x-request-id': 'r1',
          'user-agent': 'test',
        },
      },
    };

    const scrubbed = scrubEvent(event);

    assert.equal(scrubbed.request.data, undefined);
    assert.equal(scrubbed.request.cookies, undefined);
    assert.equal(scrubbed.request.query_string, undefined);
    assert.equal(scrubbed.request.url, 'https://api.example/api/auth/login');
    assert.equal(scrubbed.request.headers.authorization, undefined);
    assert.equal(scrubbed.request.headers.Cookie, undefined);
    assert.equal(scrubbed.request.headers['x-request-id'], 'r1');
    assert.equal(scrubbed.request.headers['user-agent'], 'test');
  });

  it('leaves events without a request alone', () => {
    const event = { message: 'x' };
    assert.deepEqual(scrubEvent(event), { message: 'x' });
  });
});
