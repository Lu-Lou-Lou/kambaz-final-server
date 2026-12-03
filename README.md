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

No variables are required for local development with the defaults. In production mode, `CLIENT_URL` and `SESSION_SECRET` are required.

| Variable | Purpose |
| --- | --- |
| `SERVER_ENV` | Sets the server mode. The value `production` enables production cookie and proxy settings. |
| `NODE_ENV` | Used to determine server mode when `SERVER_ENV` is unset. |
| `PORT` | HTTP listening port. Defaults to `4000`. |
| `CLIENT_URL` | Allowed browser origin for credentialed requests. Defaults to `http://localhost:3000` outside production. |
| `SESSION_SECRET` | Signs the session cookie. When omitted or blank in development, the server generates one at startup. Set a strong random value in the production environment. |

Set `DATABASE_CONNECTION_STRING` to enable MongoDB storage for quiz metadata and settings. The local server uses in-memory quiz data when this value is empty. Courses, questions, attempts, and sessions currently reset on restart.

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
