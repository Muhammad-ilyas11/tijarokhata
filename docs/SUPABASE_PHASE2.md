# Supabase — Phase 2 Plan (not connected yet)

> **Current status:** No Supabase project exists for TIJAROKHATA yet. Phase 1
> is fully local (IndexedDB). There are no Supabase keys, URLs, or
> `@supabase/*` imports anywhere in this repo. This document is the plan for
> when the owner approves provisioning.

## What Supabase will provide

- **Postgres** — schema in `migrations/0001_init.sql` (see `database/schema.md`)
- **Auth** — email/password (later phone OTP), `users.id = auth.users.id`
- **Row Level Security** — organization isolation via `is_org_member()`
  membership check on `auth.uid()`; per-role write policies on top
- **Storage** — product images, business logo, invoice PDFs
- **Realtime** — multi-device updates for sales/stock/notifications

## Steps (in order)

1. **Provision** a Supabase project (owner's account; choose a region close to
   users, e.g. `ap-south-1` Mumbai or `me-central-1`).
2. **Apply schema**: run `migrations/0001_init.sql` in the SQL editor or via
   the Supabase CLI (`supabase db push` once the CLI project is linked).
   Verify RLS is enabled on every table and test with two users in different
   organizations that neither can read the other's rows.
3. **Seed reference data**: system roles + permissions + role_permissions.
4. **Signup RPC** (`security definer`): creates `organizations` row, `users`
   profile, Owner `organization_members` row, default branch/warehouse,
   settings, and chart of accounts — atomically.
5. **Env vars** (never commit real values):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (safe in browser *because* RLS enforces access)
   - `SUPABASE_SERVICE_ROLE_KEY` — server-only, never `NEXT_PUBLIC_`, never in git
6. **Install `@supabase/supabase-js`** and implement `SupabaseAdapter`
   (`services/adapters.ts`) plus the repositories (`repositories/index.ts`)
   against PostgREST. Keep the local store as the offline cache.
7. **Sync engine**: drain `syncQueue` (push mutations with client-generated
   uuids + `updated_at`), pull changes since last sync, surface conflicts in
   the Employees/Sync UI instead of the current local simulation.
8. **Migrate local data**: on first login, offer to upload the IndexedDB
   snapshot (mapping local string ids → uuids) into the new organization.
9. **Storage buckets**: `product-images`, `logos`, `invoices` with
   organization-scoped policies (`organization_id` as first path segment).
10. **Transactional RPCs** for sale/purchase posting (stock + journal +
    invoice in one transaction) and balanced-journal enforcement.

## Security rules

- The anon key is public by design; **RLS is the security boundary** — test it.
- Service-role key only in server code / Vercel env, never shipped to browsers.
- Invite flow: Owner/Administrator invites by email; membership row created
  server-side after acceptance; role changes Owner-checked via RPC.
- Audit log rows are append-only (no update/delete policy).

## Explicitly out of scope until Phase 2 starts

- No project creation, keys, or network calls have been made.
- Phase 1 UI labels sync as local-only; do not market cloud sync before this lands.
