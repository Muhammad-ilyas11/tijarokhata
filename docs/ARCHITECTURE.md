# TIJAROKHATA — Architecture

**One Platform. Every Business. Worldwide.** Inventory, sales/POS, purchases,
customer & supplier khata (ledgers), accounting, branches & warehouses,
employees & roles, and reports — in Urdu, Pashto and English (RTL-aware).

## Phase status (honest)

| Phase | Scope | Status |
|---|---|---|
| **1 (current)** | Next.js app, local-first data in IndexedDB, sample data, offline use | ✅ Built in this repo |
| 2 | Supabase (Postgres + Auth + RLS + Storage + sync), Vercel deployment | ⏳ Designed only — **not connected**, no keys bundled. See `SUPABASE_PHASE2.md`, `VERCEL_PHASE2.md` |

Nothing in Phase 1 talks to a server. "Sync queue" entries and the retry
button are local bookkeeping/simulation, labelled as such in the UI.

## Stack

- **Next.js 15 (App Router) + React 19 + TypeScript (strict)**
- **Tailwind CSS 4** (`dark:` variants; theme toggled by class on `<html>`)
- **idb-keyval** for IndexedDB persistence; **lucide-react** icons
- **Vitest** for unit tests (`tests/`)
- Planned Phase 2: Supabase JS client, Vercel hosting

## Layout

```
app/            Next.js entry (layout, globals)
components/     Shared UI primitives (ui.tsx: Card, Btn, Input, Modal, TableWrap…)
lib/            store.tsx (state + persistence + business actions)
                calc.ts  (pure money/ledger math, CSV, formatting)
                seed.ts  (sample data)
locales/        ur / ps / en strings + direction helper
modules/        Feature screens (Dashboard, Inventory, Sales, Purchases,
                Customers, Suppliers, Accounting, Branches, Employees,
                Reports, Settings) — each default-exports a client component
types/          Domain types (AppState and entities)
services/       Adapter interfaces (Auth/Database/Storage/Sync) + Phase 2 placeholder
repositories/   Per-entity repository interfaces (Phase 2 data contract)
database/       schema.md — Postgres design
migrations/     0001_init.sql — executable Phase 2 schema + RLS
docs/           This file + Phase 2 plans
tests/          Vitest unit tests for lib/calc
```

## Data flow (Phase 1)

1. `StoreProvider` (`lib/store.tsx`) holds the whole `AppState` in React state.
2. On boot it loads the JSON snapshot from IndexedDB key
   `tijarokhata-state-v1` (falling back to `seedState()`); every change is
   written back. Language, `dir` (rtl for ur/ps) and dark class are applied to
   `<html>` from settings.
3. Modules use `useStore()` → `{ state, t, update, notify, recordSale,
   recordPurchase, recordPayment, adjustStock, transferStock, returnSale,
   returnPurchase, addProduct, resetDemo, importState }`.
   `update(fn, audit?)` clones state, applies the mutation, and optionally
   appends an audit-log entry + a pending sync-queue item.
4. All derived numbers (balances, dashboard stats, P&L…) are computed by pure
   functions in `lib/calc.ts` — never stored redundantly — so reports always
   agree with the underlying sales/purchases/payments/expenses.

Business actions keep side effects together: e.g. `recordSale` decrements
stock, writes stock movements, and posts a balanced journal entry
(Cash + Receivable = Sales Revenue) in one update.

## Conventions

- Money formatting via `fmtMoney(amount, currency, lang)`; dates via `fmtDate`.
- RTL-safe styling: logical utilities (`ps-`, `text-start`, `ms-`…) over
  physical left/right where direction matters.
- CSV export via `downloadCSV`; print/PDF via `window.print()`.
- No fake backend: anything not implemented says so in UI and docs.

## Phase 2 seams

- `services/adapters.ts` — Auth/Database/Storage/Sync interfaces;
  `SupabaseAdapter` is a throwing placeholder (no `@supabase` import, no keys).
- `repositories/index.ts` — generic CRUD + per-entity query interfaces,
  organization-scoped, ready to back with PostgREST under RLS.
- `migrations/0001_init.sql` — full schema with `organization_id` isolation
  and RLS policies based on `auth.uid()` membership.
