# Kambaz Quiz Backend

Express and TypeScript backend for the CS5610 Kambaz Quiz Final Project.

## Local setup

From the `kambaz-final-server` directory, run the following with Node.js and npm installed. Node.js 24 is the version used for local verification.

```sh
npm ci
cp -n .env.example .env
npm run dev
```

The API listens on port 4000 by default. If your frontend uses a different origin, update `CLIENT_URL` in `.env` to match its scheme, host, and port. Browser requests that use the session must include credentials.

## Environment variables

No variables are required for local development with the defaults. Production requires `CLIENT_URL`, `SESSION_SECRET`, and `DATABASE_CONNECTION_STRING`. MongoDB mode also requires a stable `SESSION_SECRET` in development.

| Variable | Purpose |
| --- | --- |
| `SERVER_ENV` | Sets the server mode. The value `production` enables production cookie and proxy settings. |
| `NODE_ENV` | Used to determine server mode when `SERVER_ENV` is unset. |
| `PORT` | HTTP listening port. Defaults to `4000`. |
| `CLIENT_URL` | Allowed browser origin for credentialed requests. Defaults to `http://localhost:3000` outside production. |
| `SESSION_SECRET` | Signs the session cookie. Required for production and MongoDB mode. In fallback development mode, a missing secret is generated at startup. |
| `DATABASE_CONNECTION_STRING` | Required in production. Enables persistent users, courses, enrollments, sessions, quizzes, questions with their answer keys, and attempts. |

Set `DATABASE_CONNECTION_STRING` and a strong, stable `SESSION_SECRET` to persist users, courses, enrollments, sessions, quizzes, questions with their answer keys, and quiz attempts. Sessions use the existing Mongoose connection and a 24-hour idle lifetime on the server. The browser cookie retains its existing session-cookie behavior. Keep the same secret across restarts.

Startup checks the unique username and user/course indexes and inserts missing user, course, and enrollment fixtures by string ID on first initialization. A completion record prevents later restarts from recreating deleted courses or enrollments. If startup reports a conflict, inspect the existing data and indexes before making any manual corrections. Existing records retain their usernames and development fixture accounts remain available locally. Fixture passwords are hashed on insert, and a successful sign-in upgrades legacy plaintext passwords in place.

In development without a connection string, data and sessions are in memory and reset on restart. Modules and assignments are in memory in both modes. MongoDB startup inserts the `QZ101` demo quiz and its three question/key pairs on first initialization when the fixture IDs are free and the fixture course exists. Existing quiz or question conflicts cause the demo seed to be skipped. A completion record prevents restart from recreating intentionally deleted fixture records.

To verify persistence, point `DATABASE_CONNECTION_STRING` at a dedicated test database, configure a stable secret, and run `npm start`. Sign in, create a course, enroll a student, and keep the session cookie. Restart with the same database and secret. Request `GET /api/users/profile` with the original cookie and verify the course, enrollment, and creator access. Sign out and verify that the old cookie returns 401. Repeat startup to verify that fixture counts and existing edits remain stable. Unenroll from a fixture course and delete a disposable fixture course, then restart again and confirm both changes persist.

For a live quiz persistence check, sign in as the fixture owner for course `1234` and an enrolled student in separate browser sessions. Confirm `QZ101` starts with three questions worth 10 points. Create one question of each type and check the editor and quiz summaries. Start and save a student attempt, edit or delete a live question as faculty, and restart with the same database and secret. Confirm the live edits persisted and the original attempt resumes with its original questions and grading. Confirm take payloads omit answer keys. Delete the quiz, verify its question and attempt records are gone from MongoDB, restart, and confirm the demo quiz stays deleted. Use a disposable test database for this deletion check.

## npm commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the dependencies pinned by the lockfile. |
| `npm run dev` | Start the server with watch mode. |
| `npm start` | Start the server without watch mode. |
| `npm run typecheck` | Check TypeScript without generating output. |
| `npm run build` | Compile the backend into `dist/`. |

## Health endpoint

With the server running, request `GET /api/health`.

```sh
curl --fail http://localhost:4000/api/health
```

The endpoint returns HTTP 200 with `{"status":"ok"}`.

## Production deployment and fixture accounts

Use Node.js 24. On Render, use the repository root, build with `npm ci && npm run build`,
and start with `npm start`. Set `SERVER_ENV=production`, the MongoDB Atlas connection
string, a stable signing secret, and the exact HTTPS Vercel origin as `CLIENT_URL`.
Render supplies `PORT`. Ensure Atlas permits the service to connect and create indexes
and collections. On Vercel, set `NEXT_PUBLIC_HTTP_SERVER` to the HTTPS Render origin
before building the frontend. Check `/api/health` and verify browser signin and profile
restoration using both roles. Keep one API instance for this release.

Production blocks the seeded administrator by its fixture ID on signin and on existing
session lookup. It also rejects the tracked fixture password for each original fixture
ID. This preserves the development fixtures and requires no Atlas migration.

Before opening repository visibility, deploy the production safeguards, inventory any
copied or renamed fixture accounts, rotate or disable credentials that may have been
reused, and revoke affected sessions. These changes do not automatically revoke
previously issued sessions for other fixture users. Rotate the session signing secret
if all existing cookies should be invalidated. Use newly registered Faculty and Student
accounts for grading. Keep Atlas credentials and the session secret in hosting settings.
