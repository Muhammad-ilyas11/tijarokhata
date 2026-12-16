# TIJAROKHATA — تجار و کھاتہ

**One Platform. Every Business. Worldwide.**

A business management app for traders and shops: inventory & stock ledger,
sales/POS, purchases, customer & supplier khata (ledgers), accounting
(cash book, journal, trial balance, P&L, balance sheet, cash flow),
branches & warehouses, employees & roles, and reports — in **Urdu, Pashto
and English** with full RTL support and dark mode.

## Phase status (honest)

- **Phase 1 — current:** local-first web app. All data is stored on the
  device in IndexedDB and works offline, with sample data to explore.
  Backup/restore is via JSON export/import in Settings.
- **Phase 2 — pending:** Supabase (Postgres, Auth, Row Level Security, cloud
  sync) and Vercel deployment. **Neither is connected yet** — there are no
  cloud keys in this repo and the sync queue is a labelled local simulation.
  The schema, adapter interfaces and plans are ready:
  [`database/schema.md`](database/schema.md),
  [`docs/SUPABASE_PHASE2.md`](docs/SUPABASE_PHASE2.md),
  [`docs/VERCEL_PHASE2.md`](docs/VERCEL_PHASE2.md).

## Setup

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

```bash
npm run build      # production build
npm run start      # serve the production build
npm run typecheck  # tsc --noEmit (strict)
npm test           # vitest unit tests
```

No environment variables are needed in Phase 1.

## Project structure

```
app/            Next.js App Router entry
components/     Shared UI primitives
lib/            store (state + IndexedDB), calc (money/ledger math), seed data
locales/        Urdu / Pashto / English strings
modules/        Feature screens: Dashboard, Inventory, Sales, Purchases,
                Customers, Suppliers, Accounting, Branches, Employees,
                Reports, Settings
types/          Domain types
services/       Auth/Database/Storage/Sync adapter interfaces (Phase 2 seams)
repositories/   Per-entity repository interfaces
database/       Postgres schema design
migrations/     0001_init.sql (Phase 2, not applied)
docs/           Architecture + Phase 2 plans
tests/          Vitest tests
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for how data flows.

## Data & privacy

Phase 1 data never leaves the browser. Use **Settings → Backup** to download
a JSON copy, and **Restore** to load it on another device. Resetting sample
data replaces everything on that device.
