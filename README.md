# Pantry App

![CI](https://github.com/AngelG0704/pantry-app/actions/workflows/ci.yml/badge.svg)

Tell the app what's in your kitchen, and it tells you what you can cook, ranked by
how many ingredients you already have and listing exactly what's missing.

**Live site:** https://pantry-client-ag.onrender.com

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/pantry-dark.png">
  <img alt="Pantry page with Soon and Expired badges and a Use soon recipe label" src="docs/images/pantry-light.png">
</picture>

**Status:** the full stack app (API, database, accounts, saved pantry with amounts and
expiry dates, recipe matching, and a React web app) is complete, tested, hardened, and
deployed at **v1.10.0**, with automated CI/CD and structured logging. See the
[Roadmap](#roadmap).

Version history lives in [CHANGELOG.md](CHANGELOG.md).

## Highlights

- **Full stack, deployed:** React and Vite on Render, an Express API on Render, PostgreSQL on Neon.
- **Gated releases:** `main` is protected, every change goes through a pull request, and Render deploys only after CI passes.
- **Versioned database migrations** with a ledger table and a runner, applied in production during the API build.
- **710 automated tests:** 223 for the server, 475 for the web app, and 12 end-to-end tests in a real browser, all run in CI.
- **Accessibility checked in CI:** every screen is audited with axe against WCAG 2.2 AA rules, in light and dark, and a violation fails the build.
- **Hardened API:** password hashing with bcrypt, JWT sessions, security headers, a CORS allowlist, rate limiting, and schema-validated input.
- **Error tracking (optional):** unexpected server and browser errors go to Sentry with the request id and no personal data; off until you set a DSN.
- **Expiry-aware pantry:** amounts, expiry dates, "Expired" and "Soon" badges, sorting, and recipes labelled with the items to use soon.
---

## Features

- **Browse** ingredients and recipes, with each recipe's ingredient list
- **Match** recipes against a set of ingredients, each result showing a match
  score and the ingredients you'd still need
- **"Almost there" filtering:** only show recipes missing at most *N* ingredients
- **Accounts:** register and log in with email and password
- **A personal pantry** that persists between sessions and is private to each user
- **Matching from your saved pantry**, updating live as you add and remove ingredients
- **A web app** (React) with an ingredient picker, ranked results, recipe details,
  and a pantry screen with amounts, expiry dates, "Expired" and "Soon" badges, sorting, search, and recipes labelled with the pantry items to use soon, in a warm theme with full light and dark modes
- **Keyboard and screen reader support:** a skip link, a title for each page, focus that follows page changes, removals, and form errors, spoken updates for search results and pantry changes, and an automated accessibility audit
- **A tested, hardened stack:** 223 server tests, 475 web app tests, and 12 end-to-end tests in a real browser, rate limiting, a CORS allowlist, security headers, and schema-validated input
- **Production-ready:** health checks, graceful shutdown, safety checks on
  production settings, structured logs with request ids, optional Sentry error tracking, and a CI pipeline that
  gates deployment

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, React Router |
| Runtime | Node.js 20.10+ (ES modules) |
| Web framework | Express |
| Database | PostgreSQL, via the `pg` driver |
| Passwords | `bcrypt` (cost 12) |
| Sessions | JSON Web Tokens (`jsonwebtoken`, HS256, 1-hour expiry) |
| Input validation | `zod` |
| Security | `helmet` (headers), `cors` (origin allowlist), `express-rate-limit` |
| Logging | `pino` and `pino-http` (structured JSON logs) |
| Error tracking | Sentry (`@sentry/node`, `@sentry/react`, `@sentry/vite-plugin`), optional |
| Configuration | `dotenv` (server), Vite environment files (client) |
| Automated tests | Node's built-in test runner and `supertest` (server); Vitest, jsdom, and React Testing Library (client); Playwright with Chromium (end-to-end) |
| Manual API testing | Postman |
| CI/CD | GitHub Actions, Dependabot |
| Hosting | Render (API and static site), Neon (PostgreSQL) |

---

## How it works

A full stack app is three programs, each with one job:

```
Browser (React app)  ──HTTP request──▶  Server (Node/Express)  ──SQL──▶  Database (PostgreSQL)
what users see      ◀──JSON response──  rules and logic         ◀─rows──  permanent storage
```

The server sits between users and data because it is the **trust boundary**:
anything running in a browser can be inspected and changed, so secrets, rules, and
ownership checks live on the server. The web app is a convenience layer; it is
never trusted to enforce anything.

### The request pipeline

Every API request passes through the same stages, in this order:

```
request logger → helmet → cors → (health checks) → rate limit → JSON parser → route → (authenticate) → validate → controller → service → database
```

| Stage | Job |
|---|---|
| **request logger** | Assigns a request id, returns it in `X-Request-Id`, and writes one log line per request |
| **helmet** | Adds security headers to every response and removes `X-Powered-By` |
| **cors** | Lets only allowlisted origins read responses; answers preflight requests before authentication |
| **health checks** | `/api/health` and `/api/health/live`, answered before rate limiting |
| **rate limit** | Caps requests per client; stricter limits on login and registration |
| **JSON parser** | Parses bodies, rejecting anything over 10 KB |
| **authenticate** | Verifies the bearer token and sets `req.user` (protected routes only) |
| **validate** | Checks input against a schema and puts the cleaned result on `req.valid` |
| **controller** | Chooses the status code and sends the response |
| **service** | Runs the SQL and shapes the data |

### Server layers

| Layer | Job | Knows about HTTP? | Knows about SQL? |
|---|---|---|---|
| **Routes** | Map a method and URL to a chain of middleware and a controller | Yes | No |
| **Middleware** | Cross-cutting concerns: logging, authentication, validation, rate limiting, errors | Yes | No |
| **Controllers** | Read validated input, choose the status code, send the response | Yes | No |
| **Services** | Run queries and shape the data | **No** | Yes |

Rules the code follows:

- Services never touch `req` or `res`, and only services import the database pool.
- A service reports facts (`null` means "not found"); the controller decides what
  that means in HTTP terms.
- Controllers never check raw input: schemas do, and controllers read `req.valid`.
  Questions that need the database (does this ingredient exist?) stay out of the
  schemas.
- Every SQL value travels as a parameter (`$1`, `$2`). User input is never
  concatenated into a query string.

### Production architecture

```
GitHub ──push──▶ GitHub Actions (tests, lint, build) ──all green──▶ Render deploys

Browser ──HTTPS──▶ Static site (React bundle)
   └────HTTPS────▶ API web service (Express) ──TLS──▶ PostgreSQL (Neon)
```

### Project structure

```
pantry-app/
├── README.md
├── CHANGELOG.md
├── render.yaml               # deployment blueprint (API and web app)
├── .github/
│   ├── workflows/ci.yml      # tests, lint, and build on every push and pull request
│   └── dependabot.yml        # weekly dependency and action updates
├── postman/                  # Postman collection and environment
├── e2e/
│   ├── package.json          # Playwright, kept apart from the server and client dependencies
│   ├── playwright.config.js  # the database guard; starts the API (3100) and web app (5174)
│   └── tests/                # helpers.js and one *.spec.js per flow
├── server/
│   ├── .env                  # secrets (never committed)
│   ├── .env.test             # test settings (never committed)
│   ├── package.json
│   ├── src/
│   │   ├── app.js            # builds the Express app and exports it
│   │   ├── server.js         # starts the server; handles shutdown and fatal errors
│   │   ├── config.js         # loads and validates settings
│   │   ├── logger.js         # the shared structured logger
│   │   ├── constants.js      # shared limits
│   │   ├── controllers/      # auth, health, ingredient, pantry, recipe
│   │   ├── db/
│   │   │   ├── migrations/   # numbered schema changes (001_baseline.sql, ...)
│   │   │   ├── migrator.js   # applies pending migrations and records them in schema_migrations
│   │   │   ├── migrate.js    # the `db:migrate` command
│   │   │   ├── pool.js       # the shared PostgreSQL connection pool
│   │   │   ├── seedData.js   # recipes and ingredients
│   │   │   └── seed.js       # runs the migrations, then loads the data
│   │   ├── middleware/       # requireAuth, validate, rateLimiters, requestLogger, errorHandler, notFound
│   │   ├── routes/           # auth, health, ingredients, pantry, recipes
│   │   ├── services/         # auth, health, token, ingredient, pantry, recipe
│   │   └── validation/       # zod schemas
│   └── tests/                # automated tests and helpers
└── client/
    ├── .env.development      # the API's address for development (not a secret)
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── main.jsx          # entry point (router and session provider)
        ├── App.jsx           # header and routes
        ├── api.js            # the one place that talks to the API
        ├── auth/             # session context, provider, token storage
        ├── components/       # picker, chips, results, forms, header
        ├── hooks/            # data loading, state logic, scroll-frame measuring
        ├── pages/            # one component per screen
        └── test/             # test setup and a fake ResizeObserver (test files sit beside the code they test)
```

### Data model

```mermaid
erDiagram
    users ||--o{ pantry_items : "has"
    ingredients ||--o{ pantry_items : "stocked in"
    recipes ||--o{ recipe_ingredients : "uses"
    ingredients ||--o{ recipe_ingredients : "appears in"

    users {
        int id PK
        text email UK
        text password_hash
        timestamptz created_at
    }
    ingredients {
        int id PK
        text name UK
    }
    recipes {
        int id PK
        text title UK
        text instructions
        int prep_minutes
    }
    recipe_ingredients {
        int recipe_id PK
        int ingredient_id PK
    }
    pantry_items {
        int user_id PK
        int ingredient_id PK
        timestamptz added_at
        date expires_on "nullable"
        numeric quantity "nullable, > 0"
        text unit "nullable, fixed list"
    }
  ```

Recipes and ingredients are many-to-many, as are users and ingredients, so each
relationship has a join table. Foreign keys, unique constraints, and a check that
emails are lowercase make the database the last line of defense against bad data.
Deleting a user removes their pantry rows. Deleting an ingredient that is still in
use is blocked.

---

## Getting started

### Prerequisites

- Node.js 20.19 or newer (the server needs 20.10+, and the client's build tool needs 20.19+)
- PostgreSQL (a local install)
- Git

### 1. Install the server

```bash
cd server
npm install
```

### 2. Create the database

```bash
psql -U postgres -c "CREATE DATABASE pantry;"
```

### 3. Configure the server

Create `server/.env`:

```
DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/pantry
JWT_SECRET=<at least 32 random characters>
```

Generate a secret with:

```bash
node -e "console.log(crypto.randomBytes(48).toString('hex'))"
```

Optional settings, all validated at startup:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | The port to listen on; hosting platforms set this for you |
| `NODE_ENV` | `development` | Set to `production` when deployed; this switches on stricter startup checks |
| `LOG_LEVEL` | `debug` (`info` in production) | One of `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated browser origins allowed to read API responses. Exact origins only: no path, trailing slash, or wildcard. |
| `TRUST_PROXY` | `0` | Number of reverse proxies in front of the app (0 to 5). Set this when deployed behind a proxy, never to `true`. |
| `RATE_LIMIT_GENERAL_MAX` | `300` | Requests per 15 minutes per IP, across `/api` |
| `RATE_LIMIT_LOGIN_MAX` | `10` | Failed logins per 15 minutes per IP |
| `RATE_LIMIT_REGISTER_MAX` | `20` | Registrations per hour per IP |
| `BCRYPT_ROUNDS` | `12` | Password hashing cost (4 to 15). Lower values are for tests only. |
| `SENTRY_DSN` | empty (off) | Sentry project address for the API. Must be a URL when set; leave it empty to turn error tracking off. |
| `SENTRY_ENVIRONMENT` | `NODE_ENV` | The environment name shown on Sentry events |
| `SENTRY_RELEASE` | Render's commit hash | The release name shown on Sentry events |

Notes:

- `.env` is read once at startup, so **restart the server after changing it**.
- If your database password contains special characters (`@ : / # %`),
  percent-encode them in the URL (for example `@` becomes `%40`).
- The server refuses to start if `JWT_SECRET` is missing or shorter than
  32 characters, or if any optional setting is malformed. Never commit `.env`.
- With `NODE_ENV=production`, it also refuses to start unless `CORS_ORIGINS` is set
  explicitly with `https://` origins only and `BCRYPT_ROUNDS` is at least 10.

### 4. Create the tables and load the data

```bash
npm run db:seed
```

This creates the tables and loads 20 recipes and 28 ingredients. It is
**idempotent**: running it again updates the data and never duplicates it.

### 5. Run the API

```bash
npm run dev
```

Then check it:

```bash
curl http://localhost:3000/api/ingredients
```

(On Windows PowerShell, use `curl.exe`, because `curl` is an alias for a different
command.)

### 6. Run the web app

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. The API must be running, and its `CORS_ORIGINS` must
include `http://localhost:5173` (the default does). The client reads the API's
address from `client/.env.development` (`VITE_API_URL`, default
`http://localhost:3000`); restart the client after changing it.

### Scripts

**Server** (`server/`):

| Script | What it does |
|---|---|
| `npm run dev` | Starts the server and restarts on code changes (`node --watch`) |
| `npm start` | Starts the server |
| `npm run db:migrate` | Applies any migrations not yet recorded in `schema_migrations` (safe to repeat) |
| `npm run db:seed` | Runs the migrations, then loads the seed data (safe to repeat) |
| `npm test` | Runs the automated test suite against the test database |
| `npm run test:coverage` | Runs the suite and prints a coverage report |

**Client** (`client/`):

| Script | What it does |
|---|---|
| `npm run dev` | Starts the Vite dev server on port 5173 |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | Checks the code with oxlint |
| `npm test` | Runs the web app's tests once (what CI runs) |
| `npm run test:watch` | Re-runs the web app's tests whenever you save |

**End-to-end** (`e2e/`):

| Script | What it does |
|---|---|
| `npm test` | Runs the end-to-end tests (`playwright test`); needs `E2E_DATABASE_URL`, see "End-to-end tests" |

---

## The web app

| Address | Login | What it shows |
|---|---|---|
| `/` | no | Search and tick ingredients, choose how many missing ones are OK, and see ranked recipes |
| `/recipes/:id` | no | A recipe's ingredients and instructions; ingredients are marked "you have this" or "you need this" using your saved pantry when logged in |
| `/login`, `/register` | no | Forms that show the server's validation messages beside each field |
| `/pantry` | **yes** | Your saved pantry: each item's amount and expiry date (rows open to edit or remove), "Expired" and "Soon" badges (soon = today to 3 days ahead, by your own calendar day), a search box, a "Sort by" control (expiry, date added, or name; soonest expiry first by default), and ranked recipes that update as you tick and untick, with a search by title or any ingredient and a "Use soon: milk (today), egg (in 2 days)" label on recipes that use a soon item (the label never changes the order); past 8 items, each list scrolls in a frame exactly 8 items tall, whatever their height (an open row grows it), never taller than the screen |
| `/account` | **yes** | Your email and join date |
| anything else | no | A "Page not found" screen |

How it's built:

- **One API module.** `src/api.js` is the only code that calls `fetch`. It adds the token, turns failures into one error type, and reports rejected tokens.
- **Hooks hold the logic, components draw the screen.** Each piece of server data has a hook (loading, error, and success state, with cancellation of stale requests), and pages stay small.
- **Where state lives.** The home-page selection lives in `App`, so it survives moving between screens (but not a reload). Per-user data such as the pantry lives inside protected pages, so nothing user-specific survives logout.
- **Optimistic pantry updates.** Ticking an ingredient updates the screen immediately and is undone with an error message if the request fails.
- **Text, never HTML.** React inserts recipe text as text, so stored content cannot inject markup.
- **One stylesheet with design tokens.** `src/index.css` defines colors, spacing, and type once on `:root`; `light-dark()` gives each color a light and a dark value, so the theme follows the device setting. Terracotta marks actions, sage marks "you have this", amber marks "use soon", and red marks "expired". No CSS framework and no third-party fonts.

### Sessions in the browser

After login, the token is kept in `localStorage` (key `pantry.token`) and sent with
each request. On reload, a stored token is verified with the server before the app
treats you as logged in. Any `401` on a request that carried a token ends the
session and sends you to the login page, then back to where you were.

**This is a trade-off:** a script running on the page could read the token. The
mitigations are React's escaping, the one-hour expiry, and loading no third-party
scripts. The stronger design, an HttpOnly cookie with refresh tokens, needs changes
on the server.

---

## API overview

The server listens on port 3000 by default (or the `PORT` it is given). All
responses are JSON.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health/live` | none | Liveness: is the process running? |
| GET | `/api/health` | none | Readiness: is the database reachable? (`200` or `503`) |
| GET | `/api/ingredients` | none | List all ingredients |
| GET | `/api/recipes/:id` | none | One recipe with its ingredient names |
| GET | `/api/recipes/match` | none | Rank recipes against ingredient ids in the URL (each with its full and missing ingredient lists) |
| POST | `/api/auth/register` | none | Create an account |
| POST | `/api/auth/login` | none | Log in and receive a token |
| GET | `/api/auth/me` | Bearer | The current user |
| GET | `/api/pantry` | Bearer | List my pantry (with each item's expiry date, amount, and when it was added) |
| POST | `/api/pantry` | Bearer | Add an ingredient to my pantry; returns the whole item (`201` new, `200` already there, unchanged) |
| DELETE | `/api/pantry/:ingredientId` | Bearer | Remove an ingredient from my pantry |
| GET | `/api/pantry/matches` | Bearer | Rank recipes against my saved pantry (same fields as `/api/recipes/match`) |
| PATCH | `/api/pantry/:ingredientId` | Bearer | Update an item's expiry date and/or amount (fields left out are unchanged) |

Exact request and response details for each endpoint are in
[CHANGELOG.md](CHANGELOG.md), under the version that introduced it.

### Conventions

- Errors are JSON of the form `{ "error": "message" }`, including unknown routes.
- Validation errors (`400`) also include `details`, a list of
  `{ "field", "message" }` entries, one per problem, so a form can show each
  message next to its field.
- Status codes carry meaning:

  | Code | Meaning |

  |---|---|
  | `200` / `201` / `204` | Success / created / success with no body |
  | `400` | The request itself is invalid |
  | `401` | Missing, invalid, or expired token (or bad login) |
  | `404` | The thing doesn't exist (or isn't yours) |
  | `409` | Conflict, such as an email that is already registered |
  | `413` | The JSON body is larger than 10 KB |
  | `429` | Too many requests; see the `Retry-After` header |
  | `500` | Server failure; the client gets a vague message and the details go to the server log |
  | `503` | `/api/health` only: the database is not reachable |

- Every response carries an `X-Request-Id` header; quote it when reporting a
  problem so it can be found in the logs.
- Every `/api` response except the health checks carries `RateLimit` and
  `RateLimit-Policy` headers showing the caller's remaining budget.
- A well-formed query that matches nothing returns `200` with `[]`, not a 404.

### Example: matching

```bash
curl "http://localhost:3000/api/recipes/match?ingredients=1,2&maxMissing=1"
```

```json
[
  {
    "id": 1,
    "title": "Scrambled eggs",
    "prepMinutes": 5,
    "matchedCount": 2,
    "totalCount": 2,
    "matchScore": 1,
    "missingIngredients": [],
    "ingredients": ["butter", "egg"]
  },
  {
    "id": 5,
    "title": "Cheese omelette",
    "prepMinutes": 10,
    "matchedCount": 2,
    "totalCount": 3,
    "matchScore": 0.67,
    "missingIngredients": ["cheese"],
    "ingredients": ["butter", "cheese", "egg"]
  }
]
```

---

## Authentication

1. `POST /api/auth/register` creates an account. Passwords are stored only as
   bcrypt hashes.
2. `POST /api/auth/login` checks the password and returns a token that is valid
   for one hour.
3. Protected requests send `Authorization: Bearer <token>`.

A token is **signed, not encrypted**: anyone holding it can read its contents, but
no one can alter it without the server's secret. For that reason it carries only
the user's id and an expiry.

**Ownership comes only from the token.** No route accepts a user id from the URL
or request body, and every pantry query is scoped to the token's user. One user
cannot see or change another user's pantry.

---

## Security and hardening

| Protection | How it works |
|---|---|
| **Brute-force limits** | 10 failed logins per 15 minutes per IP, 20 registrations per hour, 300 requests per 15 minutes overall. A blocked client gets `429` with `Retry-After`. Counters live in server memory. |
| **CORS allowlist** | Only origins in `CORS_ORIGINS` can read responses from a browser. This protects users, not the server, and is not a substitute for authentication. |
| **Security headers** | `helmet` sets headers such as `X-Content-Type-Options: nosniff`; `X-Powered-By` is removed. |
| **Input validation** | Every route's input is checked by a schema before the controller runs, with one consistent error format. |
| **Request size limit** | JSON bodies over 10 KB are rejected. |
| **Password handling** | bcrypt hashes; login takes the same time for unknown emails; identical error for a wrong password and an unknown email. |
| **Tokens** | Signed with HS256, one-hour expiry, algorithm pinned on verification. Kept in `localStorage` in the browser (see the trade-off above). |
| **Production startup checks** | With `NODE_ENV=production`, the server refuses to start with a weak bcrypt cost, a missing `CORS_ORIGINS`, or a non-HTTPS origin. |
| **Log hygiene** | Logs name exactly what they record (request id, method, path without the query string, status, timing, user id). Bodies, headers, cookies, tokens, and passwords are never written, and a test enforces it. |
| **No injected markup** | The web app renders stored text as text. `VITE_` variables are public in the browser bundle, so they never hold secrets. |
| **Database as last defense** | Unique constraints, foreign keys, and a lowercase-email check reject bad data even if application code is wrong. |

---

## How matching works

Matching is a single SQL query. Your ingredients become a table (`have`), and a
`LEFT JOIN` against each recipe's ingredient list keeps every ingredient, marking
the ones you lack with `NULL`. Then:

- `COUNT(*)` is the number of ingredients the recipe needs
- `COUNT(have.ingredient_id)` is how many you have
- the score is matched divided by total
- the missing names are collected with `ARRAY_AGG(...) FILTER (WHERE ... IS NULL)`
- every ingredient name is collected with `ARRAY_AGG(i.name ORDER BY i.name)`, with no filter

Results are ordered by score, then by number of matches, then alphabetically, so
the order is deterministic. Recipes where you have nothing are excluded, and the
optional `maxMissing` parameter limits results to recipes missing at most that
many ingredients.

The query is written once. The only difference between the two matching endpoints
is where `have` comes from: ids in the URL, or the user's saved pantry.

---

## Testing

The server has **223 automated tests** and runs against a separate database, so it never touches your development data. The web app has **475 tests** that run without a server or a network. Run them separately: `npm test` in `server/` and in `client/`. On top of both, **12 end-to-end tests** drive a real browser against the real web app, API, and a database of their own (see "End-to-end tests" below).

### One-time setup

1. Create the test database:

   ```bash
   psql -U postgres -c "CREATE DATABASE pantry_test;"
   ```

2. Create `server/.env.test` (and keep it out of Git):
   ```
   DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/pantry_test
   JWT_SECRET=test-only-secret-that-is-at-least-32-characters-long
   BCRYPT_ROUNDS=4
   CORS_ORIGINS=http://allowed.example
   RATE_LIMIT_GENERAL_MAX=10000
   RATE_LIMIT_LOGIN_MAX=5000
   RATE_LIMIT_REGISTER_MAX=1000
   LOG_LEVEL=silent
   ```

   The rate limits are deliberately different from each other and very high, so
   the suite never trips them and tests can tell which limiter handled a route.

### Running

```bash
cd server
npm test
npm run test:coverage
```

To run one file, or only tests whose name matches a word:

```bash
node --env-file=.env.test --test tests/auth.test.js
npm test -- --test-name-pattern="tampered"
```

### What's covered

| File | Tests | What it guards |
|---|---|---|
| `catalog.test.js` | 7 | Public reads, id validation, JSON 404s, recipe field names |
| `auth.test.js` | 25 | Hashing, login rules, token forgery, expiry, deleted accounts, creation date |
| `matching.test.js` | 22 | Ranking, scoring, missing and full ingredient lists, `maxMissing`, input validation |
| `pantry.test.js` | 97 | Authentication on every route, ownership (both user orders), idempotency, cascade, pantry matching, expiry dates (exact `YYYY-MM-DD`, validation, other users' items), amounts (numbers not strings, partial updates, every unit through the database check, rejected rather than rounded decimals), `addedAt` (ISO in UTC, kept on PATCH and re-add, new after remove), `POST` returning the whole item (`200` leaves the existing row unchanged) |
| `errorHandler.test.js` | 8 | Internals never leak to clients; only server errors are logged as errors and reported to error tracking, and a tracking failure never changes the answer |
| `security.test.js` | 10 | Headers, CORS allowlist and preflight, body size limit |
| `rateLimit.test.js` | 8 | Limiter behavior, and which limiter guards which route |
| `validation.test.js` | 10 | Error shape, normalization, messages clients rely on |
| `health.test.js` | 8 | Health and liveness checks, database outages becoming controlled responses, and an outage reported once per throttle window |
| `config.test.js` | 10 | Startup checks (including `SENTRY_DSN`), run in a fresh process for each case |
| `monitoring.test.js` | 9 | Error tracking is a no-op without a DSN; privacy-safe options; request id and user id tags; throttling; bodies, cookies, query strings, and credential headers removed |
| `observability.test.js` | 9 | Request ids, log levels, and that no secrets reach the logs |

### How the tests stay safe and repeatable

- **A guard rail:** the helpers refuse to run unless the database name ends in
  `_test`, before any query executes. Always use `npm test`, which loads
  `.env.test`.
- **Known state:** each file applies the schema, truncates every table
  (restarting ids), and inserts a small fixture set that is independent of the
  production seed data.
- **Files run one at a time**, since they share a database.
- **Failures are simulated, not caused:** database outages are tested by replacing
  `pool.query` with a function that throws.

### Web app tests

```bash
cd client
npm test
npm run test:watch
```

Tests render a component into a fake browser (jsdom) and find things the way a
user does: by role, label, and visible text. They never call a real API: `fetch` is
replaced in the `api.js` tests, and `api.js` or `useAuth` is replaced in the rest.
Before each test the page is emptied and mocks are reset.

| Area | Files (tests) | What it guards |
|---|---|---|
| API layer | `api.test.js` (28) | Request building, `ApiError`, network and abort handling, the unauthorized handler, partial-update bodies, and which failures are reported to error tracking (5xx and network, never 4xx or a cancel) |
| Accessibility | `App.test.jsx` (10), `usePageTitle.test.js` (3), `Announcer.test.jsx` (3) | The skip link (first Tab stop, moves focus to the content), focus moving after a page change but not on the first load, a title for each page, a hidden status region that stays on the page and says repeated words again |
| Error tracking | `monitoring.test.js` (12), `ErrorBoundary.test.jsx` (2) | A no-op without a DSN, Sentry loaded only when one is set, early errors kept until it loads, a failed load harmless, personal data removed, the crash screen and its report |
| Session | `AuthProvider.test.jsx` (11), `RequireAuth.test.jsx` (3), `tokenStorage.test.js` (5), `formErrors.test.js` (4) | Session states, login, register, logout, token storage that never throws, protected pages, form error mapping |
| Auth pages | `LoginPage.test.jsx` (9), `RegisterPage.test.jsx` (14), `AccountPage.test.jsx` (2) | Redirects, per-field errors, focus on the first field with a problem, the submitting state, the creation date |
| Search | `HomePage.test.jsx` (18), `useSearchState.test.js` (9), `useRecipeMatches.test.js` (8), `useIngredients.test.js` (6) | Picking, the 50-ingredient limit, searching, aborted requests, error and retry |
| Pantry | `PantryPage.test.jsx` (59), `PantryExpiryList.test.jsx` (46), `usePantry.test.js` (33), `useMyMatches.test.js` (11), `usePantryNames.test.js` (8) | Optimistic updates, rollback, the `404` rules, match refreshes, no names leaking between users, dates and amounts (numbers not strings, both fields kept), `addedAt` kept from every response, collapsing rows, two-step remove where focus goes afterwards, what is announced after each change (and nothing after a failed one), scroll frames (8 rows tall, growing while one of them is open), search, "Expired" and "Soon" badges from the local day (with the clock fixed), each sort order, search and sort together, a just-ticked item counting as newest, the "Use soon" label (soon items only, from the whole pantry whatever the search shows, following the clock, updated when a date is saved) |
| Helpers | `dates.test.js` (32), `sort.test.js` (12), `units.test.js` (20), `search.test.js` (3), `useScrollFrame.test.js` (11) | Expiry dates show the same day in every time zone; whole days between two dates (month, year, leap day, daylight saving); expiry status at each boundary; today as the local calendar day; every sort order, undated items last, ties by name, the input never reordered; amounts and units; search matching; the scroll frame's measured height (gaps included, rounded up, measured again on a resize or a render, one observer at a time, none without `ResizeObserver`) |
| Recipes | `RecipePage.test.jsx` (10), `useRecipe.test.js` (11), `RecipeResults.test.jsx` (35) | Display, marks, errors, retry, server ranking order, no injected markup, search by title or any ingredient, the "Use soon" label (day words, soonest first then A–Z, only on cards that use a soon item, never reordering the cards), a scroll frame 8 cards tall that follows the search and a card growing |
| Shared components | `IngredientPicker.test.jsx` (16), `SelectedIngredients.test.jsx` (6), `FormField.test.jsx` (4), `MaxMissingSelect.test.jsx` (3), `PantrySortSelect.test.jsx` (3), `SiteHeader.test.jsx` (4), `NotFoundPage.test.jsx` (1) | Filtering, limits, accessible labels and errors, navigation |

The server tests pin which fields the API sends; the client tests pin how they are
read. A field renamed on one side only is caught by the side that still pins the old
name, so change both together. For the flows they cover, the end-to-end tests catch it
either way, because they read the real API through the real screens.

Tests sit next to the code they test, so a file such as `HomePage.jsx` has
`HomePage.test.jsx` beside it. Pages and hooks are tested twice where it matters: once
with hand-built input, and once together with the real hooks.

### End-to-end tests

The suites above test each side alone: the server tests call the API directly, and the
web app tests replace the API with mocks. The end-to-end tests in `e2e/` drive a real
browser (Chromium, through Playwright) against the real web app, the real API, and a
database of their own, so they catch what neither suite can: the two sides disagreeing.

**One-time setup:**

1. Create the end-to-end database (separate from your dev and test databases):

   ```bash
   psql -U postgres -c "CREATE DATABASE pantry_e2e;"
   ```

2. Install Playwright and its browser:

   ```bash
   cd e2e
   npm install
   npx playwright install chromium
   ```

**Running.** The tests need `E2E_DATABASE_URL`. The easiest way is a file: copy
`e2e/.env.example` to `e2e/.env` (Git ignores it), put your own user and password in it, and
run the tests from any terminal:

```powershell
cd e2e
npx playwright test
npx playwright test pantry-sort    # one file
```

Or set it in the terminal instead (PowerShell; in bash, put `E2E_DATABASE_URL=...` in front of
the command). A variable that is already set wins over the file, and it only lasts for that
window:

```powershell
$env:E2E_DATABASE_URL = "postgres://USER:PASSWORD@localhost:5432/pantry_e2e"
```

Playwright starts both servers itself and stops them afterwards: the API on port
**3100** (after `npm run db:seed`, which creates the tables and loads the recipes) and
the web app on **5174**, pointed at that API. Dev servers on 3000 and 5173 are never
used, and a run fails if something is already on 3100 or 5174.

| File | What it checks |
|---|---|
| `smoke.spec.js` | The home page loads the ingredient list from the API (web app, API, CORS, and seeded database all working) |
| `auth.spec.js` | Register, log out, log back in with the same credentials, still logged in after a reload |
| `pantry-matching.spec.js` | Ticked items are saved and listed; recipe cards show the exact counts from the API ("3 of 3 ingredients", "2 of 3") and what is still needed |
| `pantry-expiry.spec.js` | With the browser clock fixed to 2026-11-10 in New York: "Soon" for today and for the 3-day boundary, "Expired" for yesterday, and the "Use soon" label without the expired item |
| `pantry-sort.spec.js` | "Expiry: soonest first" and "Expiry: latest first", undated items last in both |
| `pantry-isolation.spec.js` | Two users in separate browser contexts never see each other's pantry, in either direction |
| `a11y.spec.js` | No axe violations (WCAG 2.0 to 2.2, levels A and AA, plus best practices) in light and dark: the public pages, the signed-in pages including an open pantry row and the remove confirmation, and the error screen (6 tests) |

**How they stay safe and readable:**

- **A guard rail:** `playwright.config.js` refuses to run unless `E2E_DATABASE_URL` names
  a database called exactly `pantry_e2e`, before any server starts. It also passes
  `DATABASE_URL` and every other server setting itself, so `server/.env` (your dev
  database) can never fill a gap.
- **No shared state:** every test registers its own user with a unique email, so the
  tests need no reset and never depend on each other. `pantry_e2e` keeps the test users;
  drop and recreate it whenever you like.
- **Found like a user finds things:** by role and label, as in the web app tests. The
  assertions retry until true (up to 5 seconds), and no test sleeps for a fixed time.
- **When one fails:** the error names the locator it waited for, and
  `e2e/test-results/<test>/error-context.md` holds a snapshot of the page at that moment
  (it often shows *why*, such as an error message on screen). In CI, the HTML report is
  uploaded as an artifact, with a trace of the retry.
- **Each flow test was seen failing** for a bug caused on purpose before it was trusted; the
  1.7.0 entry in [CHANGELOG.md](CHANGELOG.md) records each break and what caught it.

### Manual testing

For exploring the API by hand, import `postman/pantry-api.postman_collection.json`
and `postman/local.postman_environment.json` into Postman, select the `Local`
environment, and send the requests in folder order (Auth first, so the login
requests can save tokens into the environment). The collection covers
authentication, ingredients, recipes, matching, the pantry, and CORS behavior, with
a test script on each request. The environment ships with empty tokens. Tests catch
regressions; Postman is for exploring.

---

## Continuous integration and deployment

### The pipeline

`.github/workflows/ci.yml` runs on every push to `main` and every pull request.
Three jobs run in parallel, each on a fresh Linux machine:

| Job | What it does |
|---|---|
| **Server tests** | Starts PostgreSQL 16, installs from the lockfile, writes its own `.env.test` (throwaway values only), and runs all 223 tests |
| **Client lint, test, and build** | Installs from the lockfile, runs oxlint, runs the 475 web app tests, and builds the production bundle |
| **End-to-end tests** | Starts PostgreSQL 16 with a `pantry_e2e` database, installs the server, client, and e2e lockfiles and Chromium, and runs the 12 Playwright tests (which start the API and the web app themselves). A failing test is retried once; if it still fails, the HTML report (with a trace of the retry) is uploaded as an artifact for 7 days |

The workflow has read-only repository permissions, and a newer push cancels an
older run of the same branch. `.github/dependabot.yml` opens weekly pull requests
for outdated server packages, client packages, end-to-end packages (Playwright), and
GitHub Actions; they run the same checks.

Because CI starts from a clean machine, it catches things your laptop hides: a file
you forgot to commit, a missing setting, or a filename casing mistake (Windows
ignores case; Linux does not).

### Recommended workflow

1. Make changes on a branch, push it, and open a pull request.
2. Wait for all three checks to pass.
3. Merge into `main`. Render then deploys the commit, but only if its checks passed,
   so a failing end-to-end run on `main` holds the deploy too.
4. Keep all three checks (**Server tests**, **Client lint and build** and **End-to-end tests**) as required checks for `main`, so a failing check blocks the merge.

In your GitHub repository settings (Settings, then Branches), require all three checks
before merging into `main` (if your plan supports it for private repositories). The
names must match the `name:` of each job in `.github/workflows/ci.yml` exactly; if a
job is renamed, update the required check too, or merges will wait for a check that
never runs.

---

## Deployment

The blueprint in `render.yaml` describes two services: the API (a Node web service)
and the web app (a static site with a single-page-app rewrite rule). The database
is a separate hosted PostgreSQL (Neon). Both Render services deploy automatically
**only after CI checks pass** (`autoDeployTrigger: checksPass`).

### Database migrations on deploy

The API's build command is `npm ci && npm run db:migrate`, so every deploy applies any
new migration to the hosted database **before** the new version starts. If a migration
fails, the build fails and the current version keeps serving. The start command never
runs migrations, so a free instance waking up from sleep doesn't touch the schema.

Because the migration runs while the old version is still live, every migration must
work with the code currently deployed: adding a table or a nullable column is safe;
renaming or dropping something the live code uses takes two releases (add and switch
first, remove later).

**Take a backup before deploying a new migration.** The free database plan keeps only a
short history, which is not a backup. From `server/`, with the hosted **direct**
connection string, A deploy starts as soon as the pull request is merged, so take the backup before clicking **Merge**.:

  $neon = Read-Host "Paste the direct connection string"
  pg_dump --format=custom --file="$HOME\pantry-backups\neon-YYYY-MM-DD-before-NNN.dump" $neon
  Remove-Variable neon

`Read-Host` keeps the password out of your PowerShell history. Keep dumps outside the
repository: they contain user emails and password hashes. To check a dump, restore it
into an empty local database with `pg_restore --no-owner --no-privileges -d <db> <file>`
and compare row counts. `pg_dump` must be the same major version as the server or newer.

### Settings that matter in production

**API service** (set in the Render dashboard; values marked secret are never
written to Git):

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` (set in the blueprint) |
| `TRUST_PROXY` | `1`, matching the one proxy hop on Render (verify this once; see below) |
| `DATABASE_URL` | The hosted database's **direct** connection string (secret). It must include `sslmode=require`. |
| `JWT_SECRET` | A **new** secret for production, not the one you use locally (secret) |
| `CORS_ORIGINS` | The web app's exact address, for example `https://your-client.onrender.com` (no trailing slash) |
| `SENTRY_DSN` | Optional: the API project's Sentry address (secret). Unset keeps error tracking off. See "Setting up Sentry". |

**Web app service:**

| Variable | Value |
|---|---|
| `VITE_API_URL` | The API's `https://` address. **This is embedded when the app is built**, so changing it requires a rebuild (a manual deploy). |
| `VITE_SENTRY_DSN` | Optional: the web app project's Sentry address. Also embedded at build time. |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Optional, build time only (secret): upload source maps so browser errors show readable stack traces. Without the token, no maps are built or uploaded. |

### First deployment, step by step

1. **Push the repository to GitHub.** Check first that `server/.env` and
   `server/.env.test` are not tracked (`git ls-files | Select-String '\.env'` should
   list only `client/.env.development`).
2. **Create the database** at your PostgreSQL host and copy its direct connection
   string.
3. **Load the recipe catalog** from your machine, using the hosted connection string
   for one command only:

   ```powershell
   $env:DATABASE_URL = 'PASTE-THE-CONNECTION-STRING-HERE'
   npm run db:seed
   Remove-Item Env:DATABASE_URL
   ```

4. **Edit the two `CHANGEME` service names** in `render.yaml` (names become part of
   the public address), then commit and push.
5. In Render, create a **Blueprint** from the repository and enter the secret
   values when asked. Use temporary guesses for the two address variables.
6. **Second pass:** once both services exist, set the API's `CORS_ORIGINS` to the
   web app's real address, set the web app's `VITE_API_URL` to the API's real
   address, and redeploy the web app so the new address is built in.

### Verifying a deployment

```powershell
curl.exe -i https://pantry-api-ag.onrender.com/api/health/live
curl.exe -i https://pantry-api-ag.onrender.com/api/health
curl.exe -i -H "Origin: https://pantry-client-ag.onrender.com" https://pantry-api-ag.onrender.com/api/ingredients
```

You should see `200` from both health checks (`"database":"up"` from the second),
and on the third a matching `Access-Control-Allow-Origin`, a
`Strict-Transport-Security` header, and no `X-Powered-By`. Then register in the web
app, build a pantry, and refresh a deep link such as `/recipes/2` to confirm the
rewrite rule works.

**Check `TRUST_PROXY` once.** Temporarily log `req.ip` in the health handler, call
the API from your own machine, and compare the logged address with your public IP.
If it shows an internal address, raise `TRUST_PROXY`; if everyone is rate limited at
once, it is too low. Remove the log line afterward.

### What to expect on the free plans

The API sleeps after about 15 idle minutes, and waking takes around a minute; the
database also sleeps and wakes in a few seconds. The first request after a quiet
period is therefore slow. An uptime monitor pinging `/api/health/live` keeps the API
awake but uses its free hours, and pinging the deep `/api/health` often would also
keep the database awake and use its compute allowance. Free-plan limits change, so
check each provider's current terms.

---

## Observability

- **Structured logs.** Each request writes one JSON line (request id, method, path,
  status, response time, and the numeric user id when logged in) at a level that
  follows the status: `info` for 2xx and 3xx, `warn` for 4xx, `error` for 5xx. In a
  terminal during development the logs are colorized and readable; elsewhere they
  are raw JSON. Set `LOG_LEVEL` to change the verbosity.
- **Request ids.** Every response includes `X-Request-Id`. To investigate a report,
  get the id (browser Network tab, or from the user) and search the logs for it. If
  a caller sends a safe `X-Request-Id` (8 to 64 letters, digits, or dashes), it is
  reused; anything else is replaced.
- **Server errors keep their details server-side.** A 5xx logs the real error and
  stack trace with the request id, while the client only sees "Something went
  wrong."
- **Health checks.** `/api/health/live` says the process is running and is what the
  hosting platform probes. `/api/health` also checks the database and returns `503`
  with no error text when it cannot answer. Neither is rate limited, and the
  liveness check is not logged.
- **Monitoring.** Point an uptime monitor at `/api/health/live` (a free plan with
  5-minute checks is enough) and send alerts to your email. Confirm the alert path
  works by pointing a second monitor at a URL that returns 404 and watching it
  alert, then delete it.
- **Shutdown and crashes.** On `SIGTERM` or `SIGINT` the server finishes in-flight
  requests, closes the database pool, and exits. Unhandled errors are logged as
  `fatal` and (with error tracking on) sent to Sentry, which gets up to 2 seconds to
  deliver before the process exits.
- **Error tracking (optional).** With a Sentry DSN set, the API reports every 5xx
  error, crash, and unhandled rejection, and a database outage seen by `/api/health`
  (at most once every 5 minutes). The web app reports 5xx answers, network failures,
  and errors thrown while rendering (which show a "Something went wrong" screen
  instead of a blank page). Each event carries the request id, so it matches a log
  line. Expected errors (every 4xx, a cancelled request) are never reported. Request
  bodies, cookies, query strings, `Authorization` headers, and emails never leave
  the app. With no DSN nothing is loaded or sent, and the browser never downloads
  the Sentry code.

### Setting up Sentry

1. Create a free Sentry account and two projects, one **Node** (the API) and one
   **React** (the web app). Copy each project's DSN.
2. Create an auth token that can upload source maps (organization settings, then
   Auth Tokens).
3. In Render, set `SENTRY_DSN` on the API service, and `VITE_SENTRY_DSN`,
   `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` on the web app service,
   then redeploy both. The DSN and release are embedded in the web app at build
   time, so the web app needs a rebuild.
4. Check it: cause one error and look for the event, with a readable stack trace,
   in Sentry. A wrong password or a missing recipe must create no event.
5. Optional: add a Sentry alert rule that emails you about new issues.

To try it locally, put `SENTRY_DSN` in `server/.env` (restart the server) and
`VITE_SENTRY_DSN` in `client/.env.local`, then throw an error on purpose and remove
it afterwards. Tests and end-to-end runs always keep error tracking off.

---

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| `password authentication failed` | The password in `DATABASE_URL` doesn't match your PostgreSQL user. Check it with `psql`, then restart the server. |
| `client password must be a string` | `DATABASE_URL` is missing from the environment, or lacks a password. Check `.env`'s location (`server/.env`) and name, then restart. |
| `ECONNREFUSED` | PostgreSQL isn't running, or the port in `DATABASE_URL` is wrong. |
| `database "pantry" does not exist` | Create it (step 2 of Getting started). |
| `relation "..." does not exist` | Run `npm run db:seed`. |
| `JWT_SECRET must be set...` on startup | Add a secret of at least 32 characters to `.env` and restart. |
| `CORS_ORIGINS must be...` on startup | An entry has a path, a trailing slash, or is a wildcard, or (in production) is missing or not `https://`. Use exact origins like `https://your-client.onrender.com`. |
| `BCRYPT_ROUNDS must be at least 10 in production` | A test setting leaked into production: remove `BCRYPT_ROUNDS` or set it to 10 or more. |
| `LOG_LEVEL must be one of...` on startup | A typo in `LOG_LEVEL`. |
| Changes to `.env` have no effect | It is read once at startup. Stop and restart the server. |
| No events appear in Sentry | The DSN is unset, empty, or for the wrong project. The server logs "error tracking enabled" at startup when it is on; the web app's DSN is embedded at build time, so redeploy it after changing `VITE_SENTRY_DSN`. A browser extension that blocks trackers can also stop the web app's events. 4xx errors are never sent, by design. |
| `401` on a protected route | The token is missing, malformed, or expired (tokens last one hour). Log in again. |
| `429 Too many requests` while testing by hand | A rate limit tripped. Restart the dev server to reset the in-memory counters, or raise the limits in `.env`. |
| Everyone gets `429` at once in production | `TRUST_PROXY` is too low, so all users look like one address. Check it as described under Deployment. |
| Web app shows "Could not reach the server" | The API isn't running, or the browser blocked the request. Open the browser console: **CORS policy** means the page's origin isn't in `CORS_ORIGINS`; `ERR_CONNECTION_REFUSED` means the API is down or `VITE_API_URL` is wrong. |
| Browser console says **Content Security Policy** | The *page* is blocking the request (not the API). Check the page's own headers. |
| Requests go to `undefined/api/...` | `client/.env.development` is missing or misnamed, or (in production) `VITE_API_URL` was not set before the build. Set it and redeploy the web app. |
| Vite says port 5173 is already in use | Another dev server holds the port. Close it; the client is pinned to 5173 because the API's default CORS allowlist expects it. |
| You are logged out unexpectedly | The token expired (one hour) or the server's `JWT_SECRET` changed. Log in again. |
| First request in production hangs for about a minute | The free-plan cold start: the API (and then the database) is waking up. |
| `/api/health` returns `503` but `/api/health/live` is fine | The database is unreachable or still waking. Check `DATABASE_URL`, then retry after a few seconds. |
| Refreshing `/recipes/2` gives a 404 in production | The static site's rewrite rule (`/*` to `/index.html`) is missing. |
| CI fails with `Cannot find module` on a path that works locally | A filename casing mismatch (Linux is case-sensitive). Make the import match the real name. |
| CI fails with `node: .env.test: not found` | The workflow's "Create the test environment file" step is missing or ran in the wrong folder. |
| Render never deploys after a push | No CI checks were detected for the commit, or a check failed. Open the GitHub Actions tab. |
| `Refusing to run tests: database "..." does not end with "_test"` | You ran the tests without `.env.test`. Use `npm test`. |
| `bad option: --env-file` | Node is older than 20.10. Update it. |
| PowerShell says `Supply values for the following parameters` after `curl` | `curl` is an alias for `Invoke-WebRequest`. Use `curl.exe`, or Postman. |
| `npm error Missing script: "test"` | You are in the wrong folder, or on a branch without the test setup. Run it in `client/` or `server/`. |
| `vitest: not found` in CI | The lockfile doesn't include the test packages. Run `npm install` in `client/` and commit `package-lock.json`. |
| A client test passes locally but fails in CI | A hardcoded date or locale, or a filename casing mismatch (Linux is case-sensitive). |
| `E2E_DATABASE_URL is not set` or `must point at a database named pantry_e2e` | The end-to-end guard: set `E2E_DATABASE_URL` to the `pantry_e2e` database in this window (see "End-to-end tests"). |
| `Executable doesn't exist at ...ms-playwright...` | Chromium isn't installed for this Playwright version. Run `npx playwright install chromium` in `e2e/`. |
| `... is already used, make sure that nothing is running on the port/url` | Something is on port 3100 or 5174 (often an earlier run that didn't exit). The end-to-end tests start their own servers; close it and run again. |
| An end-to-end test times out on a locator | Open `e2e/test-results/<test>/error-context.md`: the page snapshot usually shows why (an error alert, a still-loading page, the wrong user). |

---

## Roadmap

| Phase | Focus | Status |
|---|---|---|
| 1 | Foundations: client/server model, first Express server | Done |
| 2 | Data and structure: schema, Postgres connection, layered structure, error handling | Done |
| 3 | Recipes: detail endpoint, seed data | Done |
| 4 | Matching: ranking, missing ingredients, `maxMissing` | Done |
| 5 | Users and persistence: accounts, authentication, per-user pantry, matching from the pantry | Done |
| 6 | Quality and hardening: automated tests, security headers, CORS, rate limiting, schema validation | Done |
| 7 | Frontend: React app, ingredient picker, results, recipe detail, accounts, saved pantry | Done |
| 8 | Shipping: production readiness, deployment, CI/CD, logging and monitoring | Done |
| 9 | Frontend tests: Vitest, React Testing Library, tests for every screen, hook, and component, run in CI | Done |
| V | Visual refresh: design tokens, light and dark themes, header, controls, cards, and pages (v1.2.0) | Done |
| 10 | Database migrations: a migration ledger and runner, schema changes applied in production (v1.3.0) | Done |
| 11 | Pantry details: expiry dates, then amounts (quantity and unit) (v1.4.0 and v1.5.0) | Done |
| 12 | Expiry-aware pantry: badges, sorting, recipe search by any ingredient, "Use soon" labels, measured scroll frames (v1.6.0) | Done |
| E | End-to-end tests: Playwright in Chromium for sign-in and the pantry flows, against the real web app, API, and database, run in CI (v1.7.0) | Done |
| 14 | Error tracking: optional Sentry for the API and the web app, an error boundary, request ids on events, source maps (v1.8.0) | Done |
| 15 | Accessibility: an axe audit in CI for every screen in light and dark, a skip link, page titles, focus after page changes and removals (v1.9.0) | Done |
| 16 | Accessibility, part 2: spoken updates for results, the picker, and pantry changes; focus on the first field with a problem; named lists (v1.10.0) | Done |


Ideas for what could come next: a staging environment, cookie-based sessions with refresh tokens, bulk pantry operations, and unit conversion.

## Decisions and lessons

- **"Expires soon" is decided in the browser, never on the server.** Render runs in UTC, so a server-side "today" is wrong for most users. The browser builds today's date from its local date parts and the rule (today up to 3 days ahead) is pinned by tests.
- **Dates and numbers cross the API as plain text and numbers.** A `DATE` read as a JavaScript Date showed the previous day, and Postgres `NUMERIC` arrives as a string. Expiry dates go out as `YYYY-MM-DD` text and quantities are cast with `::float8`. Tests pin both, in a New York time zone.
- **Every migration must work with the code that is already live,** because Render applies migrations during the API build. New columns start nullable, and a rename or drop takes two releases.
- **Migrations run in the build command because Render's free plan has no pre-deploy command.** A manual `pg_dump` of the hosted database comes before any migration PR is merged, and those PRs start as drafts so the merge is a deliberate step.
- **"Use soon" only labels recipes; it never reorders them.** Reordering would have changed the server's ranking and every ordering test for a small gain.
- **Ownership tests run with both user orders.** A lookup missing its `user_id` returned the right row in one order and another user's row in the other.
- **Tests must fail first.** Twice a new test passed before its feature existed. Dropping an `ORDER BY` inside `ARRAY_AGG` also passed every test because the small data happened to come out sorted, so that test was tightened.
- **Error tracking is optional and loaded on demand.** Sentry's browser code is about 460 kB, so it is a separate chunk that is fetched only when a DSN is set; the main bundle stayed at 288 kB. Only 5xx and network failures are reported, since a 4xx is the app working as designed, and events are scrubbed of bodies, cookies, query strings, and credential headers before they leave.
- **The end-to-end tests can't touch real data.** The config refuses to run unless the database is named exactly `pantry_e2e`, and the test servers get their own settings, so they can't fall back to a development `.env`.

## Known limitations

- On the free hosting plans, the API and the database both sleep when idle, so the first request after a quiet period is slow.
- No staging environment: a commit that passes CI deploys to production.
- The web app has unit and integration tests for every screen, hook, and component, and end-to-end tests run the real web app against the real API for sign-in and the main pantry flows (matching, expiry badges and "Use soon", sorting, and keeping users apart); six more only audit accessibility. The rest (the recipe page, the home page search, the account page, pantry amounts, removing items) is joined to the API only through each side's own tests, so a field renamed on one side there is caught only if both sides' tests pin the same name. The end-to-end tests run in Chromium only.
- Error tracking is optional and off until you set a Sentry DSN. There are no metrics or dashboards, and no performance tracing or session replay: monitoring is an uptime ping with email alerts, searchable logs on the hosting platform, and (when on) Sentry's issue list. Errors that happen in the first moments of a page load, before the Sentry chunk arrives, are kept (up to 20) and sent once it loads; if the chunk is blocked, they are lost. Network failures are reported too, so a visitor who is simply offline can add noise.
- Migrations run during the API's build, and there are no down (undo) migrations: a mistake is fixed with a new migration. Backups of the hosted database are manual (`pg_dump`, see "Database migrations on deploy"), not scheduled.
- The token is stored in `localStorage`, where any script on the page could read it. Tokens cannot be revoked before they expire, and there is no refresh token, password reset, or email verification.
- Rate-limit counters are in memory: they reset on restart and aren't shared between multiple server instances. Limits are per IP, so users sharing an address share a budget, and there is no per-account lockout.
- The home-page selection is lost on reload.
- The pantry records presence, an optional expiry date, and an optional amount (quantity and unit), and has no bulk operations. Units come from a fixed list kept in three places (migration 003, the server schema, `client/src/units.js`) and aren't converted (2 cup and 500 ml are not compared). The chosen sort isn't remembered after a reload, and "today" (for the Expired and Soon badges and the "Use soon" label) is read when the page draws, so past midnight they catch up only on the next re-render. The "Use soon" label only labels: recipes keep the server's ranking, which knows nothing about expiry, and expired items are never suggested.
- Ingredient names are matched exactly, with no synonyms.
- Accessibility is checked automatically with axe, which finds only part of what can be wrong, and this is not a claim of WCAG conformance. No full manual or screen reader audit is recorded, and the spoken updates (search counts, pantry changes) are tested only for what the page puts in its live regions, not for what a particular screen reader says. The scrolling lists have no tab stop of their own: every list holds controls or links, so keyboard users already reach and scroll them. The stylesheet has no animation, transition, or smooth scrolling, so there is no motion setting to honour; add one if that changes.
- No visual regression tests: the tests check behavior, not appearance, so a CSS change that breaks the layout still passes CI. The theme also relies on `light-dark()` and `:has(`, which need a current browser.
- The site runs on the hosting platform's domain, not a custom one.

## Changelog

Every phase is recorded as a version in [CHANGELOG.md](CHANGELOG.md): what was added or changed, how it behaves, how to upgrade, and what's still missing.
