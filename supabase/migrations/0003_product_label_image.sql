-- Printed pack label shown beside the product photo on each product page.
alter table public.cfp_products add column if not exists label_image text not null default '';
