-- Daily orders (entry, packing sheet, Tally export) and the private sales dashboard data.
-- All tables are server-only: RLS is on with no policies, so only the service role
-- (used by the /api/admin routes after the session check) can read or write them.

-- Orders become a grantable section for invited admin users (only if that table exists yet,
-- i.e. migration 0005 has been applied).
do $$
begin
  if to_regclass('public.cfp_admin_users') is not null then
    alter table cfp_admin_users drop constraint if exists cfp_admin_users_sections_valid;
    alter table cfp_admin_users add constraint cfp_admin_users_sections_valid
      check (sections <@ array['products', 'parties', 'inquiries', 'growth', 'orders']);
  end if;
end $$;

create table if not exists cfp_orders (
  id uuid primary key default gen_random_uuid(),
  order_date date not null,
  customer text not null check (length(btrim(customer)) > 0 and length(customer) <= 300),
  note text not null default '' check (length(note) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'final')),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cfp_orders_date_idx on cfp_orders (order_date);

create table if not exists cfp_order_lines (
  id bigserial primary key,
  order_id uuid not null references cfp_orders (id) on delete cascade,
  sku_code text not null check (sku_code ~ '^S[0-9]{3,4}$'),
  qty_pieces integer not null check (qty_pieces > 0 and qty_pieces <= 100000)
);
create index if not exists cfp_order_lines_order_idx on cfp_order_lines (order_id);

-- Pieces per box for each SKU (set from the locked "Box sizes" tab).
create table if not exists cfp_box_sizes (
  sku_code text primary key check (sku_code ~ '^S[0-9]{3,4}$'),
  pieces_per_box integer not null check (pieces_per_box > 0 and pieces_per_box <= 10000),
  updated_at timestamptz not null default now()
);

-- Small key/value settings: 'box_password_hash', 'tally_email'.
create table if not exists cfp_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

-- The sales dashboard figures (private business data; uploaded from /admin/sales).
create table if not exists cfp_sales_data (
  id integer primary key default 1 check (id = 1),
  data jsonb not null,
  period text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

alter table cfp_orders enable row level security;
alter table cfp_order_lines enable row level security;
alter table cfp_box_sizes enable row level security;
alter table cfp_settings enable row level security;
alter table cfp_sales_data enable row level security;
