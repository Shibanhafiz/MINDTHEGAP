# Mind the Gap AI ? Deployment Guide (Phase 10 draft)

> Status: **pre-deployment / readiness draft**. No production deployment has been performed.
> Do **not** deploy until the remaining Phase 9 blockers and the security items marked "approval required" are resolved/approved.

## 1. Architecture

| Tier | Target (proposed) | Notes |
|---|---|---|
| Frontend | Vercel | Static Vite/React SPA (`frontend/`), build output `dist/` |
| Backend | Railway | FastAPI (ASGI) (`backend/`), Python 3.12 |
| Database | Existing Neon PostgreSQL project | **Do not create a new DB and never reset/drop the existing one.** |

The frontend talks to the backend over HTTPS JSON (`credentials: include` for cookie auth). The backend connects to Neon over SSL (`sslmode=require`).

## 2. Prerequisites

- Access to the existing Neon project/branch that already holds the data (migrations at `0007_phase8_admin_opp_reports`).
- Railway service for the backend; Vercel project for the frontend.
- Two strong random secrets (>= 32 chars) for `JWT_SECRET` and `CSRF_SECRET` (generate locally; never commit).
- The final frontend origin (e.g. `https://<app>.vercel.app` or custom domain) and backend origin (e.g. `https://<app>.up.railway.app`).

## 3. Environment variables

### Backend (Railway) ? required

| Name | Description | Example / note |
|---|---|---|
| `ENVIRONMENT` | `production` | enables production validation |
| `API_V1_PREFIX` | API prefix | `/api/v1` |
| `DATABASE_URL` | Neon **pooled** connection string (app runtime) | `postgresql://...neon.tech/neondb?sslmode=require&channel_binding=require` |
| `DATABASE_URL_UNPOOLED` | Neon **direct** connection string (Alembic migrations) | use the non-pooler host |
| `JWT_SECRET` | >=32 char random secret | **never commit** |
| `CSRF_SECRET` | >=32 char random secret | **never commit** |
| `JWT_ISSUER` | token issuer | `mind-the-gap-ai` |
| `JWT_AUDIENCE` | token audience | `mind-the-gap-ai-api` |
| `ACCESS_TOKEN_TTL_MINUTES` | access token lifetime | `15` (default) |
| `REFRESH_TOKEN_TTL_DAYS` | refresh token lifetime | `7` (default) |
| `CORS_ORIGINS` | exact frontend origin(s), comma-separated | `https://<your-frontend-domain>` (NO `*`) |
| `COOKIE_SECURE` | `true` in production | required |
| `COOKIE_SAMESITE` | `lax` / `strict` / `none` | see ?8 |
| `GITHUB_API_BASE_URL` | GitHub API | `https://api.github.com` |

### Frontend (Vercel)

| Name | Description | Example |
|---|---|---|
| `VITE_API_BASE_URL` | Backend API origin. **Recommended (same-origin proxy): leave UNSET** so the app calls same-origin `/api/*` and Vercel proxies to Railway. Cross-site only (approval required): `https://<your-backend>.up.railway.app` | *(unset for same-origin proxy)* |

> Never copy real values into the repo. Use `.env.example` files as templates only.

## 4. Neon database configuration

- Use the **existing** Neon project/branch (the one already at head `0007_phase8_admin_opp_reports`).
- `DATABASE_URL` = pooled endpoint (for the running app). `DATABASE_URL_UNPOOLED` = direct endpoint (for migrations).
- Keep `sslmode=require` (and `channel_binding=require` as issued by Neon).
- Do not run destructive commands (`DROP`, `TRUNCATE`, `alembic downgrade` to base, or DB reset).

## 5. Backend deployment (Railway)

1. Create a Railway service from the `backend/` directory (monorepo: set root to `backend`).
2. Build: `pip install -r requirements.txt` (or the project's install command).
3. Start (ASGI): `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Set all backend env vars above. Confirm `ENVIRONMENT=production`, `COOKIE_SECURE=true`, `CORS_ORIGINS` is the exact frontend origin.
5. Health check path: `GET /api/v1/health` (liveness/readiness). Healthy response: `200` with `{"status":"ok","version":...,"environment":...,"database":{"status":"healthy",...}}`. Unhealthy DB returns `503` with `status:"error"`.

## 6. Frontend deployment (Vercel)

1. Import the repo; set project root to `frontend/`.
2. Build command: `npm run build` (runs `tsc -b && vite build`). Output: `dist`.
3. **Same-origin API proxy (recommended / Option A):** leave `VITE_API_BASE_URL` unset. Edit `frontend/vercel.json` and replace `https://YOUR-RAILWAY-BACKEND.up.railway.app` with the real Railway backend origin (public URL, not a secret). Vercel will proxy `/api/:path*` to Railway and keep the browser same-origin (cookies remain `SameSite=Lax`).
4. SPA routing: `frontend/vercel.json` includes the `/api/:path*` proxy FIRST, then the SPA fallback `/(.*) -> /index.html`. Confirm both in Vercel (direct loads/refresh on `/dashboard` return the app; `/api/v1/health` proxies to Railway).

## 7. CORS

- `CORS_ORIGINS` must list the exact frontend origin(s) only; `*` is rejected in production by config validation.
- With **Option A (same-origin proxy)** the browser is same-origin, so CORS is not exercised by the browser; still set `CORS_ORIGINS` to the real frontend origin as a safe explicit allowlist.
- Credentials are enabled server-side; the frontend sends `credentials: 'include'`.

## 8. Cookies & CSRF (Option A ? same-site proxy, recommended)

The app uses httpOnly cookies for access/refresh tokens + a readable CSRF cookie/header (`X-CSRF-Token`).

- **Option A (recommended, implemented in config):** Vercel proxies `/api/*` to Railway, so the browser is same-origin. Keep `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax` (default). Cookies are host-only (no Domain attribute) and `Set-Cookie` is returned through the Vercel rewrite. No auth/cookie code change required.
- **Option B (cross-site, NOT applied):** only with explicit approval. Requires `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`, HTTPS, exact CORS origin, and real-domain verification. Do not apply without approval.
- CSRF: double-submit cookie (`mtg_csrf_token`, readable) + `X-CSRF-Token` header remains enforced on mutations (unchanged).

No auth-architecture change is made in this phase; this is configuration guidance only.

## 9. Database migrations (safe procedure)

1. **Back up / confirm Neon restore point** (Neon branch/point-in-time restore is the rollback lever; never drop data).
2. Run against the **direct (unpooled)** URL: `alembic upgrade head` from `backend/` with `DATABASE_URL_UNPOOLED`/`DATABASE_URL` set.
3. Confirm: `alembic current` shows `0007_phase8_admin_opp_reports (head)` and there is a single head (`alembic heads`).
4. Run migrations **before** switching traffic to a new backend version.

## 10. Health-check verification

- `GET /api/v1/health` -> `200` with `status:"ok"` and a healthy DB check (endpoint performs a DB `SELECT 1`; it returns `503` when DB is unhealthy).
- Smoke an authenticated flow against a test account only (never production user data).

## 11. Troubleshooting

- **401/refresh loops across domains:** check `COOKIE_SAMESITE`, `COOKIE_SECURE`, `CORS_ORIGINS` exact match, and that the frontend uses `credentials: 'include'` (it does).
- **CORS errors:** origin mismatch or missing scheme; confirm `CORS_ORIGINS`.
- **CSRF 403 on mutations:** ensure the browser received `mtg_csrf_token` cookie and frontend sends `X-CSRF-Token`.
- **DB connection errors:** verify `sslmode=require`, pooled vs unpooled host, and Neon IP/branch status.
- **SPA 404 on refresh:** missing Vercel rewrite to `index.html`.

## 12. Rollback

- **Frontend:** redeploy previous Vercel deployment.
- **Backend:** redeploy previous Railway image; keep DB backward-compatible (no destructive migrations were added).
- **Database:** use Neon point-in-time restore/branch restore; do NOT run down-migrations on production data without a reviewed backup plan. Migrations in this project are forward-only in practice.
