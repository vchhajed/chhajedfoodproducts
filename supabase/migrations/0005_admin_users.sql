-- Admin portal users with per-section access.
-- The owner login from the ADMIN_USERNAME / ADMIN_PASSWORD env vars keeps working
-- and is never stored here. This table holds additional people the owner invites.
-- No anon/authenticated access: only the admin API, using the service role after
-- verifying the signed admin session, can read or write it.

create table if not exists public.cfp_admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null default '',
  password_hash text,                       -- null until the invite is accepted
  is_admin boolean not null default false,  -- may manage users; implies every section
  sections text[] not null default '{}',    -- products, parties, inquiries, growth
  status text not null default 'invited'
    check (status in ('invited', 'active', 'disabled')),
  invite_token_hash text,                   -- sha256 of the one-time invite token
  invite_expires_at timestamptz,
  session_version integer not null default 1,  -- bump to sign the user out everywhere
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cfp_admin_users_email_lower check (email = lower(email)),
  constraint cfp_admin_users_sections_valid
    check (sections <@ array['products', 'parties', 'inquiries', 'growth'])
);
create unique index if not exists cfp_admin_users_email_key on public.cfp_admin_users (email);
create unique index if not exists cfp_admin_users_invite_key
  on public.cfp_admin_users (invite_token_hash) where invite_token_hash is not null;

alter table public.cfp_admin_users enable row level security;
revoke all on public.cfp_admin_users from anon, authenticated;
drop trigger if exists cfp_admin_users_set_updated_at on public.cfp_admin_users;
create trigger cfp_admin_users_set_updated_at before update on public.cfp_admin_users
  for each row execute function public.cfp_set_updated_at();
