-- Packing progress and dispatch for daily orders (run after 0010).
--  * each item can be ticked as packed
--  * quantity can be written in pieces, boxes or bags (as in the order book)
--  * an item can carry a short note (for example "+6 kg free", "unclear in notebook")
--  * an order is 'open' until it is fully packed and dispatched

alter table public.cfp_order_lines
  add column if not exists qty_unit text not null default 'pcs' check (qty_unit in ('pcs', 'box', 'bag')),
  add column if not exists packed boolean not null default false,
  add column if not exists note text not null default '' check (length(note) <= 300);

alter table public.cfp_orders
  add column if not exists stage text not null default 'open' check (stage in ('open', 'dispatched'));
