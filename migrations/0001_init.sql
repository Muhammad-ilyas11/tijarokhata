-- TIJAROKHATA — 0001_init.sql
-- Phase 2 target schema for Supabase Postgres. NOT applied in Phase 1
-- (no Supabase project is connected yet; see docs/SUPABASE_PHASE2.md).
--
-- Multi-tenancy: every business table carries organization_id and is
-- isolated by Row Level Security. A user may only touch rows of
-- organizations they belong to (organization_members), checked via auth.uid().
-- Money is numeric(14,2); quantities numeric(14,3). IDs are uuid.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tenancy --
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null, owner_name text, country text, province text, city text,
  address text, phone text, email text, industry text, business_type text,
  currency text not null default 'PKR', language text not null default 'ur'
    check (language in ('ur','ps','en')),
  financial_year text, timezone text not null default 'Asia/Karachi',
  logo_url text, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Mirrors auth.users (Supabase Auth owns credentials; never store passwords).
create table users (
  id uuid primary key, -- = auth.users.id
  email text not null unique, name text, phone text, avatar_url text,
  created_at timestamptz not null default now()
);

create table roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade, -- null = system role
  name text not null check (name in ('Owner','Administrator','Manager','Accountant',
    'Salesperson','Inventory Manager','Cashier','Viewer')),
  unique (organization_id, name)
);

create table permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique, description text
);

create table role_permissions (
  role_id uuid not null references roles(id) on delete cascade,
  permission_id uuid not null references permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, city text, address text, phone text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role_id uuid not null references roles(id),
  branch_id uuid references branches(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table warehouses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  branch_id uuid not null references branches(id) on delete cascade,
  name text not null, address text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- -------------------------------------------------------------- catalogue --
create table units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, abbreviation text, unique (organization_id, name)
);

create table product_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, parent_id uuid references product_categories(id) on delete set null,
  unique (organization_id, name)
);

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, phone text, address text, city text, email text,
  opening_balance numeric(14,2) not null default 0, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, phone text, address text, city text, email text,
  opening_balance numeric(14,2) not null default 0, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null, image_url text, sku text, barcode text,
  category_id uuid references product_categories(id) on delete set null,
  brand text, description text,
  purchase_price numeric(14,2) not null default 0,
  wholesale_price numeric(14,2) not null default 0,
  retail_price numeric(14,2) not null default 0,
  min_price numeric(14,2) not null default 0,
  stock numeric(14,3) not null default 0,
  min_stock numeric(14,3) not null default 0,
  max_stock numeric(14,3) not null default 0,
  unit_id uuid references units(id) on delete set null,
  warehouse_id uuid references warehouses(id) on delete set null,
  supplier_id uuid references suppliers(id) on delete set null,
  tax_rate numeric(6,3) not null default 0, expiry date,
  status text not null default 'active' check (status in ('active','inactive')),
  custom_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (organization_id, sku)
);
create index products_org_barcode_idx on products (organization_id, barcode);

create table product_variants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  name text not null, sku text, barcode text,
  price_delta numeric(14,2) not null default 0, stock numeric(14,3) not null default 0,
  attributes jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------- trading --
create table sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  branch_id uuid not null references branches(id),
  customer_id uuid references customers(id) on delete set null, -- null = walk-in
  invoice_no text not null, date date not null default current_date,
  subtotal numeric(14,2) not null default 0, discount numeric(14,2) not null default 0,
  tax numeric(14,2) not null default 0, total numeric(14,2) not null default 0,
  received numeric(14,2) not null default 0, balance numeric(14,2) not null default 0,
  cogs numeric(14,2) not null default 0, profit numeric(14,2) not null default 0,
  status text not null default 'completed' check (status in ('completed','partial','credit','returned')),
  created_by uuid references users(id), created_at timestamptz not null default now(),
  unique (organization_id, invoice_no)
);

create table sale_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  sale_id uuid not null references sales(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  name text not null, qty numeric(14,3) not null, price numeric(14,2) not null,
  cost numeric(14,2) not null default 0, discount numeric(14,2) not null default 0,
  tax_rate numeric(6,3) not null default 0
);

create table purchases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  branch_id uuid not null references branches(id),
  supplier_id uuid not null references suppliers(id),
  invoice_no text not null, date date not null default current_date,
  subtotal numeric(14,2) not null default 0, extra_cost numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0, tax numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0, paid numeric(14,2) not null default 0,
  balance numeric(14,2) not null default 0,
  status text not null default 'completed' check (status in ('completed','partial','credit','returned')),
  created_by uuid references users(id), created_at timestamptz not null default now(),
  unique (organization_id, invoice_no)
);

create table purchase_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  purchase_id uuid not null references purchases(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  name text not null, qty numeric(14,3) not null, price numeric(14,2) not null,
  cost numeric(14,2) not null default 0, discount numeric(14,2) not null default 0,
  tax_rate numeric(6,3) not null default 0
);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  sale_id uuid references sales(id) on delete cascade,
  purchase_id uuid references purchases(id) on delete cascade,
  number text not null, kind text not null check (kind in ('sale','purchase')),
  pdf_url text, issued_at timestamptz not null default now(),
  check (sale_id is not null or purchase_id is not null)
);

-- ------------------------------------------------------------- accounting --
create table accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  type text not null check (type in ('cash','bank','receivable','payable','income','expense','inventory','equity')),
  balance numeric(14,2) not null default 0,
  unique (organization_id, name)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  date date not null default current_date,
  kind text not null check (kind in ('customer_in','supplier_out','expense','income','transfer')),
  customer_id uuid references customers(id) on delete set null,
  supplier_id uuid references suppliers(id) on delete set null,
  party_name text not null, amount numeric(14,2) not null check (amount > 0),
  method text not null default 'Cash', note text,
  sale_id uuid references sales(id) on delete set null,
  purchase_id uuid references purchases(id) on delete set null,
  from_account_id uuid references accounts(id), to_account_id uuid references accounts(id),
  created_by uuid references users(id), created_at timestamptz not null default now()
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  branch_id uuid references branches(id) on delete set null,
  date date not null default current_date, category text not null,
  amount numeric(14,2) not null check (amount > 0), note text,
  account_id uuid references accounts(id),
  created_by uuid references users(id), created_at timestamptz not null default now()
);

create table journal_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  date date not null default current_date, memo text not null,
  sale_id uuid references sales(id) on delete set null,
  purchase_id uuid references purchases(id) on delete set null,
  payment_id uuid references payments(id) on delete set null,
  created_by uuid references users(id), created_at timestamptz not null default now()
);

create table journal_entry_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  journal_entry_id uuid not null references journal_entries(id) on delete cascade,
  account_id uuid references accounts(id),
  account_name text not null, -- denormalized label, mirrors Phase 1 journal lines
  debit numeric(14,2) not null default 0 check (debit >= 0),
  credit numeric(14,2) not null default 0 check (credit >= 0),
  check (debit = 0 or credit = 0)
);
-- Balanced-entry enforcement (sum(debit)=sum(credit)) belongs in a deferred
-- constraint trigger or an RPC that inserts entry+lines atomically (Phase 2).

-- ------------------------------------------------------------------ stock --
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  date date not null default current_date,
  product_id uuid not null references products(id) on delete cascade,
  warehouse_id uuid references warehouses(id) on delete set null,
  type text not null check (type in ('opening','in','out','adjustment','damaged','expired','transfer','return')),
  qty numeric(14,3) not null, balance_after numeric(14,3) not null, note text,
  created_by uuid references users(id), created_at timestamptz not null default now()
);

create table stock_transfers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  from_warehouse_id uuid not null references warehouses(id),
  to_warehouse_id uuid not null references warehouses(id),
  qty numeric(14,3) not null check (qty > 0),
  status text not null default 'completed' check (status in ('pending','in_transit','completed','cancelled')),
  date date not null default current_date, note text,
  created_by uuid references users(id), created_at timestamptz not null default now(),
  check (from_warehouse_id <> to_warehouse_id)
);

-- ------------------------------------------------------------------- misc --
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references users(id), action text not null, entity text not null,
  entity_id uuid, detail text, created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references users(id) on delete cascade, -- null = whole org
  title text not null, body text, read boolean not null default false,
  created_at timestamptz not null default now()
);

create table settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references organizations(id) on delete cascade,
  language text not null default 'ur' check (language in ('ur','ps','en')),
  theme text not null default 'light' check (theme in ('light','dark')),
  currency text not null default 'PKR', timezone text not null default 'Asia/Karachi',
  extra jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Helpful indexes for org-scoped list/report queries.
create index sales_org_date_idx on sales (organization_id, date desc);
create index purchases_org_date_idx on purchases (organization_id, date desc);
create index payments_org_date_idx on payments (organization_id, date desc);
create index expenses_org_date_idx on expenses (organization_id, date desc);
create index stock_movements_product_idx on stock_movements (product_id, created_at desc);
create index audit_logs_org_idx on audit_logs (organization_id, created_at desc);
create index members_user_idx on organization_members (user_id);

-- ------------------------------------------------------- Row Level Security --
-- Membership helper: is the caller an active member of this organization?
-- security definer avoids RLS recursion on organization_members.
create or replace function public.is_org_member(org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from organization_members m
    where m.organization_id = org and m.user_id = auth.uid() and m.active
  );
$$;

-- Enable RLS and add an org-isolation policy to every tenant table.
-- (Refine per-role write policies in Phase 2, e.g. only Owner/Administrator
-- may delete; the isolation policy below is the non-negotiable baseline.)
do $$
declare tbl text;
begin
  foreach tbl in array array[
    'branches','warehouses','units','product_categories','suppliers','customers',
    'products','product_variants','sales','sale_items','purchases','purchase_items',
    'invoices','accounts','payments','expenses','journal_entries','journal_entry_lines',
    'stock_movements','stock_transfers','audit_logs','notifications','settings'
  ] loop
    execute format('alter table %I enable row level security', tbl);
    execute format(
      'create policy %I on %I for all to authenticated '
      || 'using (public.is_org_member(organization_id)) '
      || 'with check (public.is_org_member(organization_id))',
      tbl || '_org_isolation', tbl);
  end loop;
end $$;

alter table organizations enable row level security;
create policy organizations_member_read on organizations
  for select to authenticated using (public.is_org_member(id));
create policy organizations_member_update on organizations
  for update to authenticated using (public.is_org_member(id))
  with check (public.is_org_member(id));
-- INSERT of an organization happens via a signup RPC (security definer) that
-- also creates the Owner membership; no direct insert policy on purpose.

alter table users enable row level security;
create policy users_self on users for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

alter table organization_members enable row level security;
create policy members_org_read on organization_members
  for select to authenticated using (public.is_org_member(organization_id));
-- Membership writes (invite/role change) go through an Owner-checked RPC.

alter table roles enable row level security;
create policy roles_read on roles for select to authenticated
  using (organization_id is null or public.is_org_member(organization_id));

alter table permissions enable row level security;
create policy permissions_read on permissions for select to authenticated using (true);

alter table role_permissions enable row level security;
create policy role_permissions_read on role_permissions
  for select to authenticated using (true);
