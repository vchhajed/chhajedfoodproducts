-- Debtors-list columns for parties: GSTIN, the debtors sales person, the buyer
-- address as written in the debtors list, and whether the party is in that list.
-- Additive only: existing rows get empty defaults and keep working.
alter table public.cfp_parties
  add column if not exists gstin text not null default '',
  add column if not exists debtor_sales_person text not null default '',
  add column if not exists buyer_address text not null default '',
  add column if not exists in_debtors boolean not null default false;

alter table public.cfp_parties drop constraint if exists cfp_parties_gstin_format;
alter table public.cfp_parties
  add constraint cfp_parties_gstin_format check (gstin = '' or gstin ~ '^[0-9A-Z]{15}$');
