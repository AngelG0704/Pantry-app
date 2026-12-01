import { describe, it, expect, vi } from 'vitest';
import { createMonitoring, scrubEvent, monitoring } from './monitoring.js';

function fakeSentry() {
  const scope = { setTag: vi.fn() };
  return {
    init: vi.fn(),
    captureException: vi.fn(),
    withScope: vi.fn((callback) => callback(scope)),
    scope,
  };
}

// The real loader is a dynamic import; tests hand in a fake one.
function loaderFor(sentry) {
  return vi.fn(() => Promise.resolve(sentry));
}

const settings = {
  dsn: 'https://abc123@o0.ingest.sentry.io/1',
  environment: 'production',
  release: 'abc',
};

describe('monitoring without a DSN', () => {
  it('stays disabled and never loads Sentry', async () => {
    const sentry = fakeSentry();
    const load = loaderFor(sentry);
    const m = createMonitoring(load);

    expect(m.init({ dsn: '' })).toBe(false);
    expect(m.init({})).toBe(false);
    expect(m.init()).toBe(false);
    m.captureError(new Error('boom'));
    await m.whenReady();

    expect(load).not.toHaveBeenCalled();
    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('the shared instance is safe to call before init', () => {
    expect(() => monitoring.captureError(new Error('boom'))).not.toThrow();
  });
});

describe('monitoring with a DSN', () => {
  it('loads Sentry only once init is called with a DSN', async () => {
    const load = loaderFor(fakeSentry());
    const m = createMonitoring(load);

    expect(load).not.toHaveBeenCalled();
    m.init(settings);
    await m.whenReady();

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('initialises Sentry with privacy-safe options', async () => {
    const sentry = fakeSentry();
    const m = createMonitoring(loaderFor(sentry));

    expect(m.init(settings)).toBe(true);
    await m.whenReady();

    const options = sentry.init.mock.calls[0][0];
    expect(options.dsn).toBe(settings.dsn);
    expect(options.environment).toBe('production');
    expect(options.release).toBe('abc');
    expect(options.sendDefaultPii).toBe(false);
    expect(options.tracesSampleRate).toBe(0);
    expect(options.beforeSend).toBe(scrubEvent);
  });

  it('captures the error with the request id from the server', async () => {
    const sentry = fakeSentry();
    const m = createMonitoring(loaderFor(sentry));
    m.init(settings);
    await m.whenReady();
    const err = new Error('boom');

    m.captureError(err, { requestId: 'req-1' });

    expect(sentry.captureException).toHaveBeenCalledWith(err);
    expect(sentry.scope.setTag).toHaveBeenCalledWith('request_id', 'req-1');
  });

  it('captures without a request id', async () => {
    const sentry = fakeSentry();
    const m = createMonitoring(loaderFor(sentry));
    m.init(settings);
    await m.whenReady();

    m.captureError(new Error('boom'));

    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    expect(sentry.scope.setTag).not.toHaveBeenCalled();
  });

  it('keeps errors that happen while Sentry is still loading and sends them once it has', async () => {
    const sentry = fakeSentry();
    const m = createMonitoring(loaderFor(sentry));
    m.init(settings);
    const early = new Error('early');

    m.captureError(early, { requestId: 'req-2' });
    expect(sentry.captureException).not.toHaveBeenCalled();

    await m.whenReady();

    expect(sentry.captureException).toHaveBeenCalledWith(early);
    expect(sentry.scope.setTag).toHaveBeenCalledWith('request_id', 'req-2');
  });

  it('keeps only a limited number of early errors', async () => {
    const sentry = fakeSentry();
    const m = createMonitoring(loaderFor(sentry));
    m.init(settings);

    for (let i = 0; i < 100; i++) {
      m.captureError(new Error(`early ${i}`));
    }
    await m.whenReady();

    expect(sentry.captureException.mock.calls.length).toBeLessThanOrEqual(20);
    expect(sentry.captureException.mock.calls.length).toBeGreaterThan(0);
  });

  it('never throws if Sentry fails to load (blocked, offline)', async () => {
    const m = createMonitoring(() => Promise.reject(new Error('chunk blocked')));

    expect(m.init(settings)).toBe(true);
    m.captureError(new Error('early'));
    await expect(m.whenReady()).resolves.toBeUndefined();

    expect(() => m.captureError(new Error('later'))).not.toThrow();
  });
});

describe('scrubEvent', () => {
  it('removes cookies, credential headers, and query strings and fragments', () => {
    const event = {
      request: {
        url: 'https://pantry.example/recipes/3?token=abc#frag',
        query_string: 'token=abc',
        cookies: { session: 'abc' },
        headers: { Authorization: 'Bearer abc', 'User-Agent': 'test' },
      },
    };

    const scrubbed = scrubEvent(event);

    expect(scrubbed.request.url).toBe('https://pantry.example/recipes/3');
    expect(scrubbed.request.query_string).toBeUndefined();
    expect(scrubbed.request.cookies).toBeUndefined();
    expect(scrubbed.request.headers.Authorization).toBeUndefined();
    expect(scrubbed.request.headers['User-Agent']).toBe('test');
  });

  it('removes the signed-in email from the event user', () => {
    const scrubbed = scrubEvent({ user: { id: '7', email: 'a@b.c', ip_address: '1.2.3.4' } });

    expect(scrubbed.user).toEqual({ id: '7' });
  });

  it('leaves events without a request alone', () => {
    expect(scrubEvent({ message: 'x' })).toEqual({ message: 'x' });
  });
});
