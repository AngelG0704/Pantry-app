const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie']);

// Runs on every event before it leaves the browser: no cookies, credential
// headers, query strings, fragments, or personal details are sent.
export function scrubEvent(event) {
  const request = event.request;

  if (request) {
    delete request.cookies;
    delete request.query_string;

    if (typeof request.url === 'string') {
      request.url = request.url.split(/[?#]/)[0];
    }

    if (request.headers) {
      for (const name of Object.keys(request.headers)) {
        if (SENSITIVE_HEADERS.has(name.toLowerCase())) {
          delete request.headers[name];
        }
      }
    }
  }

  if (event.user) {
    event.user = event.user.id === undefined ? undefined : { id: event.user.id };
  }

  return event;
}

const MAX_EARLY_ERRORS = 20;

// A factory so tests can pass a fake loader. Everything is a no-op until init()
// is given a DSN, so the app behaves as before when error tracking is not set up.
// Sentry is large (about 460 kB), so it is loaded on demand: visitors only
// download it when a DSN is configured. Errors raised while it loads are kept
// (up to MAX_EARLY_ERRORS) and sent once it is ready.
export function createMonitoring(loadSentry) {
  let enabled = false;
  let sentry = null;
  let early = [];
  let ready = Promise.resolve();

  function send(err, requestId) {
    sentry.withScope((scope) => {
      if (requestId) {
        scope.setTag('request_id', requestId);
      }
      sentry.captureException(err);
    });
  }

  return {
    init({ dsn, environment, release } = {}) {
      if (!dsn) {
        return false;
      }

      enabled = true;
      ready = loadSentry()
        .then((loaded) => {
          loaded.init({
            dsn,
            environment,
            release,
            sendDefaultPii: false,
            tracesSampleRate: 0,
            beforeSend: scrubEvent,
          });
          sentry = loaded;

          for (const { err, requestId } of early) {
            send(err, requestId);
          }
        })
        .catch(() => {
          // Blocked or offline: error tracking is a bonus, never a failure.
        })
        .finally(() => {
          early = [];
        });

      return true;
    },

    // Resolves once Sentry has loaded (or failed to). Used by tests.
    whenReady() {
      return ready;
    },

    // `requestId` is the server's X-Request-Id, so an event can be matched to a
    // server log line.
    captureError(err, { requestId } = {}) {
      if (!enabled) {
        return;
      }

      if (sentry) {
        send(err, requestId);
      } else if (early.length < MAX_EARLY_ERRORS) {
        early.push({ err, requestId });
      }
    },
  };
}

export const monitoring = createMonitoring(() => import('@sentry/react'));
