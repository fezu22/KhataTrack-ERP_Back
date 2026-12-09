# KhataTrack Backend

Express + MongoDB Atlas + JWT auth. Sits beside `khatatrack-app/` (the Vite + React frontend).

## Setup

```bash
cd backend
npm install
npm run dev     # http://localhost:4000
```

The `.env` is committed here for local dev convenience — **rotate the password
and remove this file from any public repo** before publishing.

## Auth

- `POST /api/auth/register` `{ name, shopName, email, password }`
- `POST /api/auth/login`    `{ email, password }` → `{ token, user }`
- `GET  /api/auth/me`       (Bearer)              → `{ user }`

JWT in `Authorization: Bearer <token>`. Tokens are 30-day; the frontend keeps
the token in `localStorage['khatatrack_token']`.

## Workspace (bulk sync)

The whole in-app workspace (parties, ledger, orders, …) is saved as a single
document per user for simple atomic replace. This matches the current
localStorage shape 1:1, so there is zero risk of partial writes losing data.

- `GET /api/sync`        → `{ data, updatedAt }` (empty default on first load)
- `PUT /api/sync` `{ data }` → `{ ok: true, updatedAt }`

The frontend debounces `PUT /api/sync` so edits coalesce without hammering the
DB; localStorage is kept as a fallback cache so the app still opens offline.
