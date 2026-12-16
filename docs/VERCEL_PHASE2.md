# Vercel — Phase 2 Deployment Plan (not deployed yet)

> **Current status:** TIJAROKHATA has **not** been deployed and no Vercel
> project is connected. Phase 1 runs locally (`npm run dev`). This is the
> deployment plan for when the owner approves it.

## Why Vercel

First-class Next.js hosting: zero-config builds, preview deployments per
branch/PR, global CDN, and environment-variable management. The app is
currently client-heavy (local IndexedDB), so it would also work as a static
export — but Vercel keeps the door open for Phase 2 server code (Supabase
service-role calls, webhooks, invoice generation).

## Steps (in order)

1. **Push to GitHub** (repo `tijarokhata`) with a clean `main`:
   `npm run build` and `npm test` passing locally first.
2. **Import the repo** in Vercel (owner's account) — framework preset
   auto-detects Next.js; root directory = repo root; no custom build command
   needed (`next build`), install = `npm install`.
3. **Environment variables** (Production + Preview), values from the Supabase
   project created in `SUPABASE_PHASE2.md`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   Until Phase 2, the app needs **no** env vars to run.
4. **Deploy preview**, smoke-test: onboarding, sale → stock/journal update,
   Urdu/Pashto RTL, dark mode, CSV/print, backup export/restore.
5. **Custom domain** (optional, owner decides): add domain in Vercel, set the
   DNS records Vercel shows at the registrar, wait for automatic HTTPS.
6. **Production promotion**: merge to `main` (or promote the preview) once the
   owner approves. Enable deployment protection for previews if desired.

## Operational notes

- **Data warning:** until Supabase sync lands, each visitor's data lives only
  in their own browser. A public deployment before Phase 2 is a demo, not a
  shared business system — label it as such.
- Rollbacks are one click in Vercel (previous deployment → Promote).
- Watch build logs for TypeScript errors; `npm run typecheck` mirrors CI.
- Add analytics/error tracking only with owner approval (privacy + cost).

## Explicitly not done yet

- No Vercel account connection, project, domain, or deployment exists.
- No env vars or secrets are stored in this repo.
