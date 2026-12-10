import skuList from '@/data/orderSkus.json';

/** Everything here is pure (no database, no browser) so it can be tested on its own. */

export interface OrderSku {
  code: string;
  name_en: string;
  name_hi: string;
  tally_name: string;
  /** Coded name: BRAND-TYPE-FLAVOUR[-SPL]-SIZE, for example DK-DIP-MULBERRY-SPL-1KG. */
  sku_name: string;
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
  'Spread',
  'Other',
];

export interface FamilyOption {
  sku: OrderSku;
  special: boolean;
  /** What the person picks, for example "Special · 1 kg" or "750 g". */
  label: string;
}
export interface Family {
  key: string;
  name_en: string;
  name_hi: string;
  options: FamilyOption[];
}

const SIZE_EN = /\s+\d+(\.\d+)?\s*(kg|g|L)$/i;
const SIZE_HI = /\s*\d+(\.\d+)?\s*(ग्राम|किलो|लीटर)$/;

/**
 * Groups SKUs that are the same product in different sizes. The "Special" pack (always 1 kg)
 * sits in the same family as the regular sizes, so the person entering the order has to choose
 * the size on purpose instead of getting one by default.
 */
export const FAMILIES: Family[] = (() => {
  const map = new Map<string, Family>();
  for (const sku of SKUS) {
    const special = / Special /.test(sku.name_en);
    const name_en = sku.name_en.replace(SIZE_EN, '').replace(' Special ', ' ');
    const name_hi = sku.name_hi.replace(SIZE_HI, '').replace(' स्पेशल ', ' ');
    const f = map.get(name_en) ?? { key: name_en, name_en, name_hi, options: [] };
    const size = sku.pack || 'per kg';
    f.options.push({ sku, special, label: special ? `Special · ${size}` : size });
    map.set(name_en, f);
  }
  const fams = Array.from(map.values());
  for (const f of fams)
    f.options.sort(
      (a, b) => (a.sku.pack_kg ?? 0) - (b.sku.pack_kg ?? 0) || a.sku.sort - b.sku.sort
    );
  return fams;
})();

export function searchFamilies(query: string, limit = 8): Family[] {
  const t = query.trim().toLowerCase();
  if (!t) return [];
  return FAMILIES.filter((f) =>
    f.options.some(
      (o) =>
        o.sku.name_en.toLowerCase().includes(t) ||
        o.sku.name_hi.includes(t) ||
        o.sku.tally_name.toLowerCase().includes(t)
    )
  ).slice(0, limit);
}

/** "500 g" below a kilo, "1 kg" from a kilo up. */
export const fmtWeight = (kg: number): string => {
  const r = Math.round(kg * 1000) / 1000;
  return r < 1 ? `${Math.round(r * 1000)} g` : `${r} kg`;
};

export interface SlipRow {
  sr: number;
  code: string;
  sku_name: string;
  name: string;
  name_hi: string;
  qty: number;
  /** Pieces in one box, when the line is in boxes and the box size is set. */
  per_box: number | null;
  /** Total pieces behind the line when known (pieces, or boxes with a box size). */
  pieces: number | null;
  /** Weight of one piece, for example "500 g". Empty when the item has no pack weight. */
  per: string;
  unit: 'Kg';
  qty_unit: QtyUnit;
  note: string;
  /** Qty times weight per piece, in kg. Null when the item has no pack weight. */
  total_kg: number | null;
}
export type QtyUnit = 'pcs' | 'box' | 'bag';
export const QTY_UNITS: QtyUnit[] = ['pcs', 'box', 'bag'];
export type Stage = 'open' | 'dispatched';

export interface OrderLine {
  sku_code: string;
  /** The quantity as ordered, in `qty_unit` (the field keeps its old name; it is pieces by default). */
  qty_pieces: number;
  qty_unit?: QtyUnit;
  /** Ticked when this item has been packed. */
  packed?: boolean;
  note?: string;
}
export interface OrderInput {
  id?: string;
  order_date: string;
  customer: string;
  note: string;
  status: 'draft' | 'final';
  /** 'dispatched' once the fully packed order has left. */
  stage?: Stage;
  lines: OrderLine[];
}

export const lineKey = (l: Pick<OrderLine, 'sku_code' | 'qty_unit'>) =>
  `${l.sku_code}|${l.qty_unit ?? 'pcs'}`;

/** How many items are packed, and whether the order is ready for delivery. */
export function packProgress(order: Pick<OrderInput, 'lines' | 'stage'>) {
  const total = order.lines.length;
  const packed = order.lines.filter((l) => l.packed).length;
  const state: 'dispatched' | 'ready' | 'topack' =
    order.stage === 'dispatched'
      ? 'dispatched'
      : total > 0 && packed === total
        ? 'ready'
        : 'topack';
  return { total, packed, state };
}

/** Pieces behind a line when they can be worked out: pieces as written, or boxes times box size. */
export function linePieces(l: OrderLine, boxSizes: Record<string, number> = {}): number | null {
  const unit = l.qty_unit ?? 'pcs';
  if (unit === 'pcs') return l.qty_pieces;
  if (unit === 'box' && boxSizes[l.sku_code]) return l.qty_pieces * boxSizes[l.sku_code];
  return null;
}

/**
 * Rows for the printed order slip: product, SKU, quantity, weight per piece, unit and total kg.
 * Example: 30 pouches of 500 g is qty 30, per "500 g", total 15 kg. No rates.
 */
export function slipRows(
  lines: OrderLine[],
  boxSizes: Record<string, number> = {}
): {
  rows: SlipRow[];
  totalPieces: number;
  totalKg: number;
} {
  const rows: SlipRow[] = [];
  let totalPieces = 0;
  let totalKg = 0;
  for (const l of lines) {
    const sku = SKU_BY_CODE.get(l.sku_code);
    if (!sku) continue;
    const unit = l.qty_unit ?? 'pcs';
    const pieces = linePieces(l, boxSizes);
    const total_kg =
      sku.pack_kg && pieces !== null ? Math.round(sku.pack_kg * pieces * 1000) / 1000 : null;
    rows.push({
      sr: rows.length + 1,
      code: sku.code,
      sku_name: sku.sku_name,
      name: sku.name_en,
      name_hi: sku.name_hi,
      qty: l.qty_pieces,
      qty_unit: unit,
      per_box: unit === 'box' && boxSizes[l.sku_code] ? boxSizes[l.sku_code] : null,
      pieces,
      per: sku.pack_kg ? fmtWeight(sku.pack_kg) : '',
      unit: 'Kg',
      total_kg,
      note: l.note ?? '',
    });
    totalPieces += pieces ?? 0;
    totalKg += total_kg ?? 0;
  }
  return { rows, totalPieces, totalKg: Math.round(totalKg * 1000) / 1000 };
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
  const stage: Stage = o.stage === 'dispatched' ? 'dispatched' : 'open';
  if (!Array.isArray(o.lines) || !o.lines.length) throw new Error('Add at least one item.');
  if (o.lines.length > 200) throw new Error('Too many items in one order.');
  const merged = new Map<string, OrderLine>();
  for (const l of o.lines) {
    const line = l as Record<string, unknown>;
    const code = String(line?.sku_code ?? '');
    const qty = Number(line?.qty_pieces);
    const qty_unit: QtyUnit = QTY_UNITS.includes(line?.qty_unit as QtyUnit)
      ? (line.qty_unit as QtyUnit)
      : 'pcs';
    const lineNote = typeof line?.note === 'string' ? line.note.trim() : '';
    if (!SKU_BY_CODE.has(code)) throw new Error(`Unknown item ${code}.`);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 100000)
      throw new Error('Quantities must be whole numbers above zero.');
    if (lineNote.length > 300) throw new Error('An item note is too long (max 300 characters).');
    const key = `${code}|${qty_unit}`;
    const prev = merged.get(key);
    merged.set(key, {
      sku_code: code,
      qty_pieces: (prev?.qty_pieces ?? 0) + qty,
      qty_unit,
      packed: (prev ? !!prev.packed : true) && line?.packed === true,
      note: [prev?.note, lineNote].filter(Boolean).join('; '),
    });
  }
  const lines = Array.from(merged.values());
  if (stage === 'dispatched' && !lines.every((l) => l.packed))
    throw new Error(
      'Tick every item as packed before dispatching, or remove the items that go later.'
    );
  const id = typeof o.id === 'string' && /^[0-9a-f-]{36}$/i.test(o.id) ? o.id : undefined;
  return { id, order_date: o.order_date, customer, note, status, stage, lines };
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
  /** Pieces that are known (as pieces, or boxes with a known box size). */
  pieces: number;
  /** Boxes and bags counted as written when the box size is not set. */
  rawBoxes: number;
  rawBags: number;
  /** The quantity as ordered, for example "2 box + 15 pcs". */
  ordered: string;
  kg: number | null;
  split: BoxSplit;
}
/**
 * Adds up every order line by SKU, in packing order (category, then catalogue order).
 * Pass `onlyUnpacked` for the packing team's list: ticked items are left out.
 */
export function packingRows(
  orders: Pick<OrderInput, 'lines'>[],
  boxSizes: Record<string, number>,
  onlyUnpacked = false
): PackRow[] {
  const totals = new Map<string, { pieces: number; boxes: number; bags: number; pcs: number }>();
  for (const o of orders)
    for (const l of o.lines) {
      if (onlyUnpacked && l.packed) continue;
      const t = totals.get(l.sku_code) ?? { pieces: 0, boxes: 0, bags: 0, pcs: 0 };
      const unit = l.qty_unit ?? 'pcs';
      const pieces = linePieces(l, boxSizes);
      if (unit === 'pcs') t.pcs += l.qty_pieces;
      if (pieces !== null) t.pieces += pieces;
      else if (unit === 'box') t.boxes += l.qty_pieces;
      else t.bags += l.qty_pieces;
      totals.set(l.sku_code, t);
    }
  const rank = (c: string) => {
    const i = CATEGORY_ORDER.indexOf(c);
    return i < 0 ? 99 : i;
  };
  return Array.from(totals.entries())
    .map(([code, t]) => {
      const sku = SKU_BY_CODE.get(code)!;
      const known = boxSizes[code];
      const ordered = [
        t.pcs ? `${t.pcs} pcs` : '',
        t.pieces - t.pcs > 0 ? `${(t.pieces - t.pcs) / (known || 1)} box` : '',
        t.boxes ? `${t.boxes} box` : '',
        t.bags ? `${t.bags} bag` : '',
      ]
        .filter(Boolean)
        .join(' + ');
      return {
        sku,
        pieces: t.pieces,
        rawBoxes: t.boxes,
        rawBags: t.bags,
        ordered,
        kg: sku.pack_kg && t.pieces ? Math.round(sku.pack_kg * t.pieces * 100) / 100 : null,
        split: boxSplit(t.pieces, boxSizes[code]),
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

/**
 * One row per customer and item, with the item name exactly as it is written in Tally.
 * Boxes are turned into pieces when the box size is set; otherwise the box count is written
 * with the unit "Box" and a narration so the Tally person knows to convert it.
 */
export function tallyCsv(
  orders: (Pick<OrderInput, 'order_date' | 'customer' | 'lines'> & { note?: string })[],
  boxSizes: Record<string, number> = {}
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
      const pieces = linePieces(l, boxSizes);
      const unit = l.qty_unit ?? 'pcs';
      const narration = [
        o.note ?? '',
        pieces === null ? `Ordered in ${unit}, ${unit} size not set` : '',
        l.note ?? '',
      ]
        .filter(Boolean)
        .join(' | ');
      rows.push([
        `${d}-${m}-${y}`,
        'Sales',
        o.customer,
        sku.tally_name,
        pieces ?? l.qty_pieces,
        pieces === null ? (unit === 'box' ? 'Box' : 'Bag') : perKg ? 'Kg' : 'Nos',
        narration,
      ]);
    }
  }
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
