# Bus Booking Seva

Event-based bus booking app with separate registrations for **Advance Sewa** and **Sant Samagam**, passenger lists, reports, fares, areas, users, and a dashboard.

## Local development

```bash
npm install
cp .env.example .env      # set DATABASE_URL and secrets
npm run db:setup          # apply server/schema.sql
npm run dev               # API on :5000, Vite client on :5173
```

Vite proxies `/api` to `http://localhost:5000`, so the client needs no API URL locally.

## Production deployment (recommended split)

Client on **Vercel**, API + Postgres hosted separately (Render / Railway / Fly.io / VPS).

### 1. Hosted Postgres

Create a database (e.g. Neon or Vercel Postgres) and copy its connection string, including `sslmode=require`.

The server applies the idempotent schema automatically on startup, so `npm run db:setup` is optional. Run it manually if you prefer:

```bash
DATABASE_URL='postgres://...?sslmode=require' npm run db:setup
```

### 2. API host

Deploy the repo as a **Node** service using root directory `.` (repo root).

- Build command: `npm install` (workspace deps)
- Start command: `npm run start`

Environment variables:

| Variable | Example | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://user:pass@host/db?sslmode=require` | Required |
| `SESSION_SECRET` | long random string | Keep stable; changing it logs everyone out |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | `admin` / strong password | Seeded on startup |
| `USER_USERNAME` / `USER_PASSWORD` | `user` / strong password | Seeded on startup |
| `CORS_ORIGIN` | `https://your-app.vercel.app` | Comma-separated; supports `*` wildcards |
| `NODE_ENV` | `production` | Enables `SameSite=None; Secure` cookies |
| `DATABASE_SSL` | `true` | Only if your provider needs explicit TLS |
| `PORT` | injected by host | Defaults to 5000 |

Verify: `GET https://your-api-host/api/health` → `{"status":"ok","database":"connected"}`.

#### Alternative: API on Vercel too

Vercel detects Express apps with zero config. Create a **second** Vercel project from the same repo:

- **Root directory:** `server`
- **Framework preset:** Express (auto-detected)
- **Environment variables:** the same set as above, plus `DATABASE_URL` (or Vercel's `POSTGRES_URL` — both are supported)
- **Health check path:** `/api/health`

The schema is applied and default users are seeded on the first request, so no manual DB step is required.

### 3. Vercel client

Import the GitHub repo with:

- **Framework preset:** Vite
- **Root directory:** `client`
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variable:** `VITE_API_URL=https://your-api-host`

`VITE_API_URL` is baked in at build time — set it before deploying and redeploy after changing it. Do **not** append `/api`; the client adds that itself.

This repo also ships `client/.env.production` with the current API origin, so builds work without extra dashboard configuration. A `VITE_API_URL` environment variable set in Vercel takes priority over that file.

The client still works without `VITE_API_URL` when served by the Express server itself (same-origin).

### Cross-origin auth notes

- The client sends `credentials: 'include'`; the API responds with `Access-Control-Allow-Credentials: true`.
- `CORS_ORIGIN` must be an exact origin (scheme + host, no trailing slash), not `*`.
- With `NODE_ENV=production`, session cookies are `HttpOnly; Secure; SameSite=None`, which allows the Vercel frontend to stay logged in across sites.
- If the API and client share a parent domain you may set `COOKIE_DOMAIN=.example.com`; otherwise leave it unset.
