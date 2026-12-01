import * as Sentry from '@sentry/node';

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie']);

// Runs on every event before it leaves the server. Mirrors the redaction list in
// logger.js: no bodies, cookies, query strings, or credential headers are sent.
export function scrubEvent(event) {
    const request = event.request;

    if (!request) {
        return event;
    }

    delete request.data;
    delete request.cookies;
    delete request.query_string;

    if (typeof request.url === 'string') {
        request.url = request.url.split('?')[0];
    }

    if (request.headers) {
        for (const name of Object.keys(request.headers)) {
            if (SENSITIVE_HEADERS.has(name.toLowerCase())) {
                delete request.headers[name];
            }
        }
    }

    return event;
}

// A factory so tests can pass a fake Sentry. Everything is a no-op until init()
// is given a DSN, so the app behaves as before when error tracking is not set up.
export function createMonitoring(sentry, { now = Date.now } = {}) {
    let enabled = false;
    const lastSent = new Map();

    return {
        init({ dsn, environment, release }) {
            if (!dsn) {
                return false;
            }

            sentry.init({
                dsn,
                environment,
                release,
                sendDefaultPii: false,
                tracesSampleRate: 0,
                beforeSend: scrubEvent,
            });
            enabled = true;
            return true;
        },

        // `throttleKey` and `throttleMs` limit how often one kind of error is sent
        // (used for the health check, which a monitor pings every minute).
        captureError(err, req, { throttleKey, throttleMs = 0 } = {}) {
            if (!enabled) {
                return;
            }

            if (throttleKey) {
                const last = lastSent.get(throttleKey);

                if (last !== undefined && now() - last < throttleMs) {
                    return;
                }
                lastSent.set(throttleKey, now());
            }

            sentry.withScope((scope) => {
                if (req?.id) {
                    scope.setTag('request_id', String(req.id));
                }
                if (req?.user?.id !== undefined) {
                    scope.setUser({ id: String(req.user.id) });
                }
                sentry.captureException(err);
            });
        },

        async flush(timeoutMs) {
            if (!enabled) {
                return true;
            }
            return sentry.flush(timeoutMs);
        },
    };
}

export const monitoring = createMonitoring(Sentry);
