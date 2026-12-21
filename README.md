# Dengue Zap! — Aedes Defense | ISc 2027

Fast, high-concurrency setup keeping the **exact same lightweight UI** (~55 KB Vanilla HTML/JS + optimized Canvas 2D) paired with a **NestJS + Fastify + PostgreSQL + Redis** backend.

## What's Included
- **Frontend:** `dengue_zap_aedes_defense_v2.html`
  - **100% same UI/layout/colors**
  - **Canvas 2D performance optimizations:** Offscreen Canvas caching (background & electric bat sprites), zero real-time `shadowBlur`, object pooling (particles & floating text), DOM ref caching, `roundRect` fallback for older phones, pauses rendering when modals are open or tab is hidden
  - **Smooth gradual speed ramp:** Insects smoothly accelerate from `1.00×` (start) to `2.50×` (end of 60s), wobble intensifies gradually, and spawn interval smoothly tightens from `1.18s` → `0.36s`
  - **Optional Prize Claim Form** on Game Over (Name + optional checkbox to reveal **Phone Number** & **Email** — stored privately in PostgreSQL, **never** shown on the public leaderboard)
  - **Offline/fallback safety:** Uses NestJS API when available and gracefully falls back to `localStorage` if backend is offline
- **Backend:** `backend/` (NestJS 11 + Fastify 5 + Prisma 6 + PostgreSQL 16 + Redis 7 via `ioredis`)
  - Signed HMAC session tokens (`POST /api/game/start`) + server-side anti-cheat sanity checks
  - Redis Sorted Set (`ZADD`/`ZREVRANGE`) + bounded Top-N cache (`5, 10, 20, 50`) with automatic rebuild from PostgreSQL
  - Helmet, Brotli/Gzip compression, strict CORS, global throttling, Pino logger, Swagger (`/api/docs` in dev)
  - Health endpoint (`GET /api/health`)
  - API-key-protected prize claim export (`GET /api/admin/prize-entries`)
- **Docker:** `docker-compose.yml` + multi-stage `backend/Dockerfile`

---

## Run with Docker Compose (Recommended)
1. Start Docker Desktop.
2. Copy `.env.example` to `.env` and change the passwords/secrets:
   ```powershell
   Copy-Item .env.example .env
   ```
3. Start PostgreSQL + Redis + NestJS API:
   ```powershell
   docker compose up -d --build
   ```
4. Check health:
   ```powershell
   curl http://localhost:3000/api/health
   ```
5. Open `dengue_zap_aedes_defense_v2.html` directly (or serve via a static server like `npx serve . -l 8080`).

## Run Backend Locally (Without Dockerizing NestJS)
1. Start only PostgreSQL & Redis via Docker (or local installs):
   ```powershell
   docker compose up -d postgres redis
   ```
2. Configure and start the NestJS API:
   ```powershell
   cd backend
   Copy-Item .env.example .env
   npm install
   npx prisma generate
   npx prisma db push
   npm run start:dev
   ```
3. Swagger docs (dev mode): `http://localhost:3000/api/docs`

## Export Prize Claim Entries (Admin Only)
Phone numbers and emails are **never** returned by `GET /api/leaderboard`. To fetch prize applicants:
```powershell
curl -H "x-admin-api-key: YOUR_ADMIN_API_KEY" http://localhost:3000/api/admin/prize-entries
```

## Production Frontend (Cloudflare Pages)
Deploy `dengue_zap_aedes_defense_v2.html` (renamed/copied as `index.html` if desired) to **Cloudflare Pages**, and set `window.DENGUE_ZAP_API_URL = "https://your-api-domain.com"` before the script tag (or edit `API_BASE_URL` in the HTML).
