import skuList from '@/data/orderSkus.json';

/** Everything here is pure (no database, no browser) so it can be tested on its own. */

export interface OrderSku {
  code: string;
  name_en: string;
  name_hi: string;
  tally_name: string;
  brand: string;
  category: string;
  category_hi: string;
  pack: string;
  pack_kg: number | null;
  sort: number;
}

export const SKUS: OrderSku[] = skuList as OrderSku[];
export const SKU_BY_CODE = new Map(SKUS.map((s) => [s.code, s]));
export const CATEGORY_ORDER = [
  'Chatni',
  'Dip',
  'Sweet Coconut',
  'Coconut Flakes',
  'Syrup',
  'Other',
];

export interface OrderLine {
  sku_code: string;
  qty_pieces: number;
}
export interface OrderInput {
  id?: string;
  order_date: string;
  customer: string;
  note: string;
  status: 'draft' | 'final';
  lines: OrderLine[];
}

export const isDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Validates an order from the browser. Throws a message a person can act on. */
export function validateOrder(value: unknown): OrderInput {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid order.');
  const o = value as Record<string, unknown>;
  if (!isDate(o.order_date)) throw new Error('Choose the order date.');
  const customer = typeof o.customer === 'string' ? o.customer.trim() : '';
  if (!customer) throw new Error('Enter the customer name.');
  if (customer.length > 300) throw new Error('Customer name is too long.');
  const note = typeof o.note === 'string' ? o.note.trim() : '';
  if (note.length > 1000) throw new Error('Note is too long (max 1000 characters).');
  const status = o.status === 'final' ? 'final' : 'draft';
  if (!Array.isArray(o.lines) || !o.lines.length) throw new Error('Add at least one item.');
  if (o.lines.length > 200) throw new Error('Too many items in one order.');
  const merged = new Map<string, number>();
  for (const l of o.lines) {
    const line = l as Record<string, unknown>;
    const code = String(line?.sku_code ?? '');
    const qty = Number(line?.qty_pieces);
    if (!SKU_BY_CODE.has(code)) throw new Error(`Unknown item ${code}.`);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 100000)
      throw new Error('Quantities must be whole numbers above zero.');
    merged.set(code, (merged.get(code) ?? 0) + qty);
  }
  const lines = Array.from(merged.entries()).map(([sku_code, qty_pieces]) => ({
    sku_code,
    qty_pieces,
  }));
  const id = typeof o.id === 'string' && /^[0-9a-f-]{36}$/i.test(o.id) ? o.id : undefined;
  return { id, order_date: o.order_date, customer, note, status, lines };
}

export interface BoxSplit {
  boxes: number | null;
  loose: number;
  known: boolean;
}
/** Whole boxes plus loose pieces. Unknown box size leaves everything as pieces. */
export function boxSplit(pieces: number, perBox: number | null | undefined): BoxSplit {
  if (!perBox || perBox <= 0) return { boxes: null, loose: pieces, known: false };
  return { boxes: Math.floor(pieces / perBox), loose: pieces % perBox, known: true };
}

export interface PackRow {
  sku: OrderSku;
  pieces: number;
  kg: number | null;
  split: BoxSplit;
}
/** Adds up every order line by SKU, in packing order (category, then catalogue order). */
export function packingRows(
  orders: Pick<OrderInput, 'lines'>[],
  boxSizes: Record<string, number>
): PackRow[] {
  const totals = new Map<string, number>();
  for (const o of orders)
    for (const l of o.lines) totals.set(l.sku_code, (totals.get(l.sku_code) ?? 0) + l.qty_pieces);
  const rank = (c: string) => {
    const i = CATEGORY_ORDER.indexOf(c);
    return i < 0 ? 99 : i;
  };
  return Array.from(totals.entries())
    .map(([code, pieces]) => {
      const sku = SKU_BY_CODE.get(code)!;
      return {
        sku,
        pieces,
        kg: sku.pack_kg ? Math.round(sku.pack_kg * pieces * 100) / 100 : null,
        split: boxSplit(pieces, boxSizes[code]),
      };
    })
    .sort((a, b) => rank(a.sku.category) - rank(b.sku.category) || a.sku.sort - b.sku.sort);
}

const csvCell = (v: string | number) => {
  let s = String(v);
  // Stop spreadsheet formula injection from a typed customer name.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per customer and item, with the item name exactly as it is written in Tally. */
export function tallyCsv(
  orders: (Pick<OrderInput, 'order_date' | 'customer' | 'lines'> & { note?: string })[]
): string {
  const head = [
    'Date',
    'Voucher Type',
    'Party Name',
    'Item Name (Tally)',
    'Quantity',
    'Unit',
    'Narration',
  ];
  const rows: (string | number)[][] = [];
  for (const o of [...orders].sort(
    (a, b) => a.order_date.localeCompare(b.order_date) || a.customer.localeCompare(b.customer)
  )) {
    const [y, m, d] = o.order_date.split('-');
    for (const l of o.lines) {
      const sku = SKU_BY_CODE.get(l.sku_code);
      if (!sku) continue;
      const perKg = sku.category === 'Coconut Flakes';
      rows.push([
        `${d}-${m}-${y}`,
        'Sales',
        o.customer,
        sku.tally_name,
        l.qty_pieces,
        perKg ? 'Kg' : 'Nos',
        o.note ?? '',
      ]);
    }
  }
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
