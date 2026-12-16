# TIJAROKHATA — Database Schema (Phase 2 design)

> **Status: designed, not deployed.** Phase 1 stores everything locally in
> IndexedDB (`lib/store.tsx`). This schema is the Postgres/Supabase target for
> Phase 2; the executable version is [`migrations/0001_init.sql`](../migrations/0001_init.sql).
> No Supabase project is connected yet — see `docs/SUPABASE_PHASE2.md`.

## Principles

- **Multi-tenant by organization.** Every business table has
  `organization_id uuid not null → organizations(id)`. A business = one
  organization; branches/warehouses live inside it.
- **Isolation by Row Level Security**, not by trusting the client: policies
  allow a row only when `is_org_member(organization_id)` — i.e. an active
  `organization_members` row exists for `auth.uid()`.
- **Money** `numeric(14,2)`, **quantities** `numeric(14,3)`, ids `uuid`
  (`gen_random_uuid()`), timestamps `timestamptz`.
- **Auth is Supabase Auth.** `users.id = auth.users.id`; passwords are never
  stored in app tables.
- Phase 1 `types/index.ts` maps 1:1 onto these tables (camelCase → snake_case),
  so local data can be migrated row-by-row in Phase 2.

## Tables

### Tenancy & access
| Table | Purpose / key columns |
|---|---|
| `organizations` | The business profile (name, owner, country…currency, language, timezone, logo) |
| `users` | App profile mirroring `auth.users` (email, name, phone) |
| `roles` | Owner, Administrator, Manager, Accountant, Salesperson, Inventory Manager, Cashier, Viewer (system roles have `organization_id null`) |
| `permissions` / `role_permissions` | Permission keys (e.g. `sales.create`) granted per role |
| `organization_members` | user ↔ organization with role, home branch, active flag; unique per pair |
| `branches` | Shop/branch locations |
| `warehouses` | Stock locations, each belonging to a branch |

### Catalogue & parties
| Table | Purpose |
|---|---|
| `units` | Bag, Piece, Packet, Kg… per organization |
| `product_categories` | Categories (optional parent for nesting) |
| `products` | SKU/barcode, prices (purchase/wholesale/retail/min), stock + min/max, warehouse, supplier, tax rate, expiry, status, `custom_fields jsonb` |
| `product_variants` | Size/pack variants with own SKU/barcode/stock |
| `customers` / `suppliers` | Contact details + opening balance (khata) |

### Trading
| Table | Purpose |
|---|---|
| `sales` + `sale_items` | Invoice no (unique per org), branch, customer (null = walk-in), totals, received/balance, COGS/profit, status |
| `purchases` + `purchase_items` | Supplier, extra cost, paid/balance, status |
| `invoices` | Issued invoice documents (PDF URL in Storage) linked to a sale/purchase |

### Accounting
| Table | Purpose |
|---|---|
| `accounts` | Chart of accounts: cash, bank, receivable, payable, income, expense, inventory, equity |
| `payments` | `customer_in`, `supplier_out`, `expense`, `income`, `transfer` (with from/to accounts) |
| `expenses` | Categorised expenses, optional branch/account |
| `journal_entries` + `journal_entry_lines` | Double-entry journal; each line debit XOR credit |

### Stock & system
| Table | Purpose |
|---|---|
| `stock_movements` | opening/in/out/adjustment/damaged/expired/transfer/return with balance-after |
| `stock_transfers` | Warehouse → warehouse transfers with status |
| `audit_logs` | Who did what, per organization |
| `notifications` | Per-user or org-wide, read flag |
| `settings` | One row per organization: language, theme, currency, timezone, `extra jsonb` |

## RLS policy pattern

Enabled on every table. Tenant tables share one isolation policy (generated
in the migration):

```sql
create or replace function public.is_org_member(org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from organization_members m
                 where m.organization_id = org
                   and m.user_id = auth.uid() and m.active);
$$;

alter table products enable row level security;
create policy products_org_isolation on products
  for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
```

Special cases: `organizations` is readable/updatable by members, created only
via a signup RPC that also inserts the Owner membership; `users` is self-only;
membership writes go through an Owner-checked RPC; `roles`/`permissions` are
read-only reference data. Per-role write restrictions (e.g. Viewer cannot
insert, only Owner deletes) layer on top in Phase 2 using `role_permissions`.

## Notes / open items for Phase 2

- Balanced journal entries (`sum(debit) = sum(credit)`) need a deferred
  constraint trigger or an atomic RPC — noted in the migration.
- Stock decrements on sale should be transactional (RPC) to avoid overselling
  under concurrency; Phase 1 does it in local state.
- Local Phase 1 ids are short strings; migration to uuid happens on first sync.
- Soft-delete/audit columns (`deleted_at`) can be added where recovery matters.
