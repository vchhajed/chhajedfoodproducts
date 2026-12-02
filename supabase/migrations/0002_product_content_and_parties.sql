-- Deploy before using product-content editing or the private party importer.
alter table public.cfp_products add column if not exists content jsonb not null default '{}'::jsonb;

create table if not exists public.cfp_parties (
  id text primary key,
  name text not null,
  sales_group text not null,
  owner text not null default 'Unassigned',
  owner_status text not null default 'Needs confirmation',
  state text not null default '',
  area text not null default '',
  register_entries integer not null default 0 check (register_entries >= 0),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  source_note text not null default '',
  updated_at timestamptz not null default now(),
  constraint coordinates_together check ((latitude is null) = (longitude is null))
);
alter table public.cfp_parties enable row level security;
-- No anon/authenticated policies or grants. Admin routes use the service role
-- only after checking the existing signed admin session.
revoke all on public.cfp_parties from anon, authenticated;
drop trigger if exists cfp_parties_set_updated_at on public.cfp_parties;
create trigger cfp_parties_set_updated_at before update on public.cfp_parties
  for each row execute function public.cfp_set_updated_at();

create table if not exists public.cfp_inquiries (
  id bigint generated always as identity primary key,
  inquiry_type text not null,
  full_name text not null,
  email text not null,
  phone text not null,
  company text not null default '',
  product text not null default '',
  message text not null,
  created_at timestamptz not null default now()
);
alter table public.cfp_inquiries enable row level security;
revoke all on public.cfp_inquiries from anon, authenticated;
