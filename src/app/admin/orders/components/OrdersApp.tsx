'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_ORDER,
  SKUS,
  SKU_BY_CODE,
  boxSplit,
  packingRows,
  searchFamilies,
  slipRows,
  lineKey,
  packProgress,
  QTY_UNITS,
  type OrderInput,
  type OrderLine,
} from '@/lib/orders';

type Stored = OrderInput & { id: string };
type Filter = 'all' | 'topack' | 'ready' | 'dispatched';
type Tab = 'enter' | 'slip' | 'pack' | 'tally' | 'boxes';
type Setup = {
  boxSizes: Record<string, number>;
  hasPassword: boolean;
  tallyEmail: string;
  emailConfigured: boolean;
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const niceDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const fI = (v: number) => v.toLocaleString('en-IN');

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Something went wrong.');
  return body as T;
}
const post = (url: string, data: unknown) =>
  api<Record<string, unknown>>(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });

const btn = 'rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50';
const primary = `${btn} bg-primary text-primary-foreground hover:opacity-90`;
const ghost = `${btn} border border-border bg-background hover:bg-muted`;
const field = 'rounded-md border border-border bg-background px-3 py-2 text-sm';

export default function OrdersApp() {
  const [tab, setTab] = useState<Tab>('enter');
  const [date, setDate] = useState(today());
  const [orders, setOrders] = useState<Stored[]>([]);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [o, s] = await Promise.all([
        api<{ orders: Stored[] }>(`/api/admin/orders?date=${date}`),
        api<Setup>('/api/admin/orders/setup'),
      ]);
      setOrders(o.orders);
      setSetup(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load.');
    } finally {
      setLoading(false);
    }
  }, [date]);
  useEffect(() => {
    void load();
  }, [load]);

  const tabs: [Tab, string][] = [
    ['enter', 'Enter orders'],
    ['slip', 'Print orders'],
    ['pack', 'Packing sheet'],
    ['tally', 'Tally file'],
    ['boxes', 'Box sizes'],
  ];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-4 print:hidden">
        <label className="text-sm">
          <span className="mb-1 block text-muted-foreground">Order date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className={field}
          />
        </label>
        <div role="tablist" aria-label="Orders sections" className="flex flex-wrap gap-2">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`${btn} ${tab === k ? 'bg-secondary text-secondary-foreground' : 'border border-border hover:bg-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 print:hidden"
        >
          {error}
        </p>
      )}
      {loading && !orders.length && !error ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          {tab === 'enter' && (
            <EnterTab date={date} orders={orders} boxSizes={setup?.boxSizes ?? {}} reload={load} />
          )}
          {tab === 'slip' && (
            <SlipTab date={date} orders={orders} boxSizes={setup?.boxSizes ?? {}} />
          )}
          {tab === 'pack' && (
            <PackTab date={date} orders={orders} boxSizes={setup?.boxSizes ?? {}} />
          )}
          {tab === 'tally' && <TallyTab date={date} orders={orders} setup={setup} reload={load} />}
          {tab === 'boxes' && setup && <BoxesTab setup={setup} reload={load} />}
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Enter orders */

function EnterTab({
  date,
  orders,
  boxSizes,
  reload,
}: {
  date: string;
  orders: Stored[];
  boxSizes: Record<string, number>;
  reload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<Stored | null>(null);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const withState = orders.map((o) => ({ o, p: packProgress(o) }));
  const matches = (state: string, f: Filter) =>
    f === 'all' || state === (f === 'topack' ? 'topack' : f);
  const count = (f: Filter) => withState.filter(({ p }) => matches(p.state, f)).length;
  const shown = withState.filter(({ p }) => matches(p.state, filter));

  async function save(o: Stored, patch: Partial<Stored>) {
    setMsg('');
    try {
      await post('/api/admin/orders', { ...o, ...patch });
      await reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save.');
    }
  }
  const toggle = (o: Stored, key: string) =>
    save(o, { lines: o.lines.map((l) => (lineKey(l) === key ? { ...l, packed: !l.packed } : l)) });
  const packAll = (o: Stored) => save(o, { lines: o.lines.map((l) => ({ ...l, packed: true })) });
  async function removeLine(o: Stored, key: string) {
    const l = o.lines.find((x) => lineKey(x) === key);
    const name = l ? SKU_BY_CODE.get(l.sku_code)?.name_en : '';
    if (o.lines.length === 1) {
      setMsg('That is the only item. Delete the whole order instead.');
      return;
    }
    if (!window.confirm(`Remove ${name} from ${o.customer}'s order? It will not be sent now.`))
      return;
    await save(o, { lines: o.lines.filter((x) => lineKey(x) !== key) });
  }
  async function remove(o: Stored) {
    if (!window.confirm(`Delete the order for ${o.customer}?`)) return;
    try {
      await api(`/api/admin/orders?id=${o.id}`, { method: 'DELETE' });
      await reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not delete.');
    }
  }

  if (creating || editing)
    return (
      <OrderForm
        date={date}
        order={editing}
        boxSizes={boxSizes}
        suggestions={Array.from(new Set(orders.map((o) => o.customer)))}
        onDone={async () => {
          setCreating(false);
          setEditing(null);
          await reload();
        }}
      />
    );

  const chips: [Filter, string][] = [
    ['all', 'All'],
    ['topack', 'To pack'],
    ['ready', 'Ready for delivery'],
    ['dispatched', 'Dispatched'],
  ];
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter orders">
          {chips.map(([k, label]) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={`${btn} ${filter === k ? 'bg-secondary text-secondary-foreground' : 'border border-border hover:bg-muted'}`}
            >
              {label} ({count(k)})
            </button>
          ))}
        </div>
        <button className={primary} onClick={() => setCreating(true)}>
          Add an order
        </button>
      </div>
      {!orders.length && (
        <p className="text-sm text-muted-foreground">No orders yet for {niceDate(date)}.</p>
      )}
      {msg && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {msg}
        </p>
      )}
      <div className="space-y-3">
        {shown.map(({ o, p }) => (
          <article
            key={o.id}
            className={`rounded-xl border bg-card p-4 ${p.state === 'ready' ? 'border-green-500' : 'border-border'} ${p.state === 'dispatched' ? 'opacity-70' : ''}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-headline text-lg font-bold">{o.customer}</h3>
              <div className="flex flex-wrap items-center gap-2">
                {o.status !== 'final' && (
                  <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-semibold text-amber-900">
                    Needs checking
                  </span>
                )}
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                    p.state === 'ready'
                      ? 'bg-green-100 text-green-800'
                      : p.state === 'dispatched'
                        ? 'bg-gray-200 text-gray-700'
                        : 'bg-blue-100 text-blue-900'
                  }`}
                >
                  {p.state === 'ready'
                    ? 'Ready for delivery'
                    : p.state === 'dispatched'
                      ? 'Dispatched'
                      : `To pack · ${p.packed}/${p.total} packed`}
                </span>
              </div>
            </div>
            {o.note && <p className="mt-1 text-sm text-muted-foreground">{o.note}</p>}
            <ul className="mt-2 space-y-1 text-sm">
              {o.lines.map((l) => {
                const sku = SKU_BY_CODE.get(l.sku_code);
                const key = lineKey(l);
                return (
                  <li key={key} className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={!!l.packed}
                      disabled={p.state === 'dispatched'}
                      onChange={() => void toggle(o, key)}
                      aria-label={`Packed: ${sku?.name_en}`}
                      className="mt-1 h-5 w-5 shrink-0"
                    />
                    <span className={`flex-1 ${l.packed ? 'text-muted-foreground' : ''}`}>
                      <span className={l.packed ? 'line-through' : ''}>{sku?.name_en}</span>
                      {l.note && <span className="block text-xs text-amber-800">{l.note}</span>}
                    </span>
                    <span className="tabular-nums font-semibold">
                      {fI(l.qty_pieces)} {l.qty_unit ?? 'pcs'}
                    </span>
                    {p.state !== 'dispatched' && (
                      <button
                        className="text-xs text-red-700 underline"
                        onClick={() => void removeLine(o, key)}
                        aria-label={`Remove ${sku?.name_en}`}
                      >
                        Remove
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {p.state === 'dispatched' ? (
                <button className={ghost} onClick={() => save(o, { stage: 'open' })}>
                  Undo dispatch
                </button>
              ) : (
                <>
                  {p.state === 'topack' && (
                    <button className={ghost} onClick={() => packAll(o)}>
                      Mark all packed
                    </button>
                  )}
                  <button
                    className={primary}
                    disabled={p.state !== 'ready'}
                    title={
                      p.state === 'ready' ? '' : 'Tick every item, or remove the ones that go later'
                    }
                    onClick={() => save(o, { stage: 'dispatched' })}
                  >
                    Dispatch
                  </button>
                  <button className={ghost} onClick={() => setEditing(o)}>
                    Edit
                  </button>
                  {o.status !== 'final' && (
                    <button className={ghost} onClick={() => save(o, { status: 'final' })}>
                      Mark as checked
                    </button>
                  )}
                </>
              )}
              <button className={ghost} onClick={() => remove(o)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function OrderForm({
  date,
  order,
  boxSizes,
  suggestions,
  onDone,
}: {
  date: string;
  order: Stored | null;
  boxSizes: Record<string, number>;
  suggestions: string[];
  onDone: () => Promise<void>;
}) {
  const [customer, setCustomer] = useState(order?.customer ?? '');
  const [note, setNote] = useState(order?.note ?? '');
  const [lines, setLines] = useState<OrderLine[]>(order?.lines ?? []);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const found = useMemo(() => searchFamilies(q), [q]);

  const add = (code: string) => {
    setLines((cur) =>
      cur.some((l) => l.sku_code === code)
        ? cur
        : [...cur, { sku_code: code, qty_pieces: 1, qty_unit: 'pcs', packed: false, note: '' }]
    );
    setQ('');
  };
  const patchLine = (key: string, patch: Partial<OrderLine>) =>
    setLines((cur) => cur.map((l) => (lineKey(l) === key ? { ...l, ...patch } : l)));
  const setQty = (key: string, v: string) =>
    patchLine(key, { qty_pieces: Math.max(0, Math.floor(Number(v) || 0)) });

  async function save(status: 'draft' | 'final') {
    setBusy(true);
    setMsg('');
    try {
      await post('/api/admin/orders', {
        id: order?.id,
        order_date: date,
        customer,
        note,
        status,
        stage: order?.stage ?? 'open',
        lines: lines.filter((l) => l.qty_pieces > 0),
      });
      await onDone();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-headline text-xl font-bold">
        {order ? 'Edit order' : 'New order'} · {niceDate(date)}
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block">Customer</span>
          <input
            list="customers"
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            className={`${field} w-full`}
            placeholder="Customer name as in Tally"
          />
          <datalist id="customers">
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label className="text-sm">
          <span className="mb-1 block">Note (optional)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={`${field} w-full`}
            placeholder="Delivery or packing note"
          />
        </label>
      </div>

      <div className="mt-5">
        <label className="text-sm">
          <span className="mb-1 block">
            Add an item: type the name, then choose the size. The Special tub (SPECIAL band on the
            label) is the 1 kg pack.
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`${field} w-full`}
            placeholder="for example: sweetheart, मलाई, kesar 1 kg"
          />
        </label>
        {found.length > 0 && (
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-background">
            {found.map((f) => (
              <li key={f.key} className="px-3 py-2">
                <span className="block text-base font-semibold">{f.name_hi}</span>
                <span className="block text-xs text-muted-foreground">{f.name_en}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {f.options.length > 1 ? 'Choose the size:' : 'Only one size:'}
                </span>
                <span className="mt-1 flex flex-wrap gap-2">
                  {f.options.map((o) => (
                    <button
                      key={o.sku.code}
                      type="button"
                      onClick={() => add(o.sku.code)}
                      className={`rounded-full border px-3 py-1 text-sm font-semibold hover:bg-muted ${o.special ? 'border-amber-500 bg-amber-50 text-amber-900' : 'border-border'}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
        {q.trim() && !found.length && (
          <p className="mt-2 text-sm text-muted-foreground">No item matches “{q}”.</p>
        )}
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="px-2 py-2 text-left">Item</th>
              <th className="px-2 py-2 text-right">Qty</th>
              <th className="px-2 py-2 text-right">Unit</th>
              <th className="px-2 py-2 text-center">Packed</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const s = SKU_BY_CODE.get(l.sku_code)!;
              const key = lineKey(l);
              const unit = l.qty_unit ?? 'pcs';
              const split = boxSplit(l.qty_pieces, boxSizes[l.sku_code]);
              return (
                <tr key={key} className="border-b border-border align-top">
                  <td className="px-2 py-2">
                    <span className="block font-semibold">{s.name_hi}</span>
                    <span className="block text-xs text-muted-foreground">{s.name_en}</span>
                    <span className="mt-0.5 inline-block rounded bg-muted px-2 py-0.5 text-xs font-semibold">
                      {/ Special /.test(s.name_en) ? 'Special · ' : ''}
                      {s.pack || 'per kg'}
                    </span>
                    <input
                      value={l.note ?? ''}
                      onChange={(e) => patchLine(key, { note: e.target.value })}
                      aria-label={`Note for ${s.name_en}`}
                      placeholder="Note (optional)"
                      className={`${field} mt-1 block w-full text-xs`}
                    />
                  </td>
                  <td className="px-2 py-2 text-right">
                    <input
                      type="number"
                      min={1}
                      value={l.qty_pieces || ''}
                      onChange={(e) => setQty(key, e.target.value)}
                      aria-label={`Quantity of ${s.name_en}`}
                      className={`${field} w-24 text-right`}
                    />
                    {unit === 'pcs' && split.known && (
                      <span className="mt-1 block text-xs tabular-nums text-muted-foreground">
                        {split.boxes} box{split.boxes === 1 ? '' : 'es'}
                        {split.loose ? ` + ${split.loose}` : ''}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <select
                      value={unit}
                      onChange={(e) =>
                        patchLine(key, { qty_unit: e.target.value as OrderLine['qty_unit'] })
                      }
                      aria-label={`Unit for ${s.name_en}`}
                      className={field}
                    >
                      {QTY_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={!!l.packed}
                      onChange={(e) => patchLine(key, { packed: e.target.checked })}
                      aria-label={`Packed: ${s.name_en}`}
                      className="h-5 w-5"
                    />
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      className="text-red-700 underline"
                      onClick={() => setLines((c) => c.filter((x) => lineKey(x) !== key))}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
            {!lines.length && (
              <tr>
                <td colSpan={5} className="px-2 py-6 text-center text-muted-foreground">
                  No items yet. Search above to add one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {msg && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {msg}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button className={primary} disabled={busy} onClick={() => save('final')}>
          Save as final
        </button>
        <button className={ghost} disabled={busy} onClick={() => save('draft')}>
          Save as draft
        </button>
        <button className={ghost} disabled={busy} onClick={() => void onDone()}>
          Cancel
        </button>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Order slip */

function SlipTab({
  date,
  orders,
  boxSizes,
}: {
  date: string;
  orders: Stored[];
  boxSizes: Record<string, number>;
}) {
  const [only, setOnly] = useState('all');
  if (!orders.length)
    return (
      <p className="text-sm text-muted-foreground">There are no orders on {niceDate(date)}.</p>
    );
  const shown = only === 'all' ? orders : orders.filter((o) => o.id === only);
  const [y, m, d] = date.split('-');
  const unknownBoxes = shown.reduce(
    (n, o) => n + o.lines.filter((l) => l.qty_unit === 'box' && !boxSizes[l.sku_code]).length,
    0
  );
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <label className="text-sm">
          <span className="mb-1 block text-muted-foreground">Customer</span>
          <select value={only} onChange={(e) => setOnly(e.target.value)} className={field}>
            <option value="all">All customers (one page each)</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.customer}
              </option>
            ))}
          </select>
        </label>
        <button className={primary} onClick={() => window.print()}>
          Print
        </button>
        {orders.some((o) => o.status !== 'final') && (
          <p className="text-sm text-amber-800">Some orders are still drafts.</p>
        )}
      </div>
      {unknownBoxes > 0 && (
        <p className="mb-4 text-sm text-amber-800 print:hidden">
          {unknownBoxes} box line{unknownBoxes === 1 ? ' has' : 's have'} no pieces-per-box yet, so
          the pieces and kg show “—”. Set them in “Box sizes”.
        </p>
      )}
      {shown.map((o) => {
        const { rows, totalPieces, totalKg } = slipRows(o.lines, boxSizes);
        const cell = 'border border-black px-2 py-1.5';
        const head = `${cell} bg-gray-100 text-center align-middle font-bold leading-tight`;
        const hi = (t: string, en: string) => (
          <>
            <span className="block text-base">{t}</span>
            <span className="block text-xs font-semibold">{en}</span>
          </>
        );
        return (
          <section
            key={o.id}
            className="mb-8 max-w-4xl break-after-page bg-white p-6 text-black last:break-after-auto print:mb-0 print:max-w-none print:p-0"
          >
            <header className="mb-3 flex items-end justify-between gap-4 border-b-2 border-black pb-2">
              <div>
                <p className="text-sm font-semibold">ऑर्डर · Order</p>
                <h2 className="text-2xl font-bold">M/s. {o.customer}</h2>
              </div>
              <p className="whitespace-nowrap text-lg">
                <span className="text-sm font-semibold">दिनांक · Date: </span>
                {d}/{m}/{y.slice(2)}
              </p>
            </header>
            {o.note && <p className="mb-2 text-sm print:hidden">Note: {o.note}</p>}
            <table className="w-full table-fixed border-collapse border-2 border-black text-base">
              <colgroup>
                <col style={{ width: '5%' }} />
                <col style={{ width: '33%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '7%' }} />
                <col style={{ width: '14%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th className={head}>{hi('क्र.', 'Sr')}</th>
                  <th className={head}>{hi('माल का नाम', 'Product Name')}</th>
                  <th className={head}>{hi('मात्रा', 'Qty')}</th>
                  <th className={head}>{hi('नग / बॉक्स', 'Pcs / box')}</th>
                  <th className={head}>{hi('कुल नग', 'Total pcs')}</th>
                  <th className={head}>{hi('वज़न / नग', 'Weight / pc')}</th>
                  <th className={head}>{hi('यूनिट', 'Unit')}</th>
                  <th className={head}>{hi('कुल किलो', 'Total kg')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.sr} className="break-inside-avoid align-middle">
                    <td className={`${cell} text-center`}>{r.sr}</td>
                    <td className={cell}>
                      <span className="block text-base font-bold leading-snug">{r.name_hi}</span>
                      <span className="block text-xs leading-snug">{r.name}</span>
                    </td>
                    <td className={`${cell} whitespace-nowrap text-center font-bold tabular-nums`}>
                      {fI(r.qty)} {r.qty_unit}
                    </td>
                    <td className={`${cell} text-center tabular-nums`}>
                      {r.qty_unit === 'box' ? (r.per_box ? fI(r.per_box) : '—') : ''}
                    </td>
                    <td className={`${cell} text-center tabular-nums`}>
                      {r.pieces === null ? '—' : fI(r.pieces)}
                    </td>
                    <td className={`${cell} whitespace-nowrap text-center tabular-nums`}>
                      {r.per || '—'}
                    </td>
                    <td className={`${cell} text-center`}>{r.unit}</td>
                    <td className={`${cell} whitespace-nowrap text-center font-bold tabular-nums`}>
                      {r.total_kg === null ? '—' : `${fI(r.total_kg)} kg`}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td className={cell} colSpan={4}>
                    कुल · Total
                  </td>
                  <td className={`${cell} text-center tabular-nums`}>{fI(totalPieces)}</td>
                  <td className={cell} />
                  <td className={`${cell} text-center`}>Kg</td>
                  <td className={`${cell} whitespace-nowrap text-center tabular-nums`}>
                    {fI(totalKg)} kg
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Packing sheet */

function PackTab({
  date,
  orders,
  boxSizes,
}: {
  date: string;
  orders: Stored[];
  boxSizes: Record<string, number>;
}) {
  const [mode, setMode] = useState<'all' | 'each'>('all');
  const [withPacked, setWithPacked] = useState(false);
  const open = useMemo(() => orders.filter((o) => o.stage !== 'dispatched'), [orders]);
  const rowsAll = useMemo(
    () => packingRows(open, boxSizes, !withPacked),
    [open, boxSizes, withPacked]
  );
  const missing = rowsAll.filter((r) => !r.split.known).length;

  if (!orders.length)
    return (
      <p className="text-sm text-muted-foreground">There are no orders on {niceDate(date)}.</p>
    );
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <div className="flex gap-2">
          <button
            className={`${btn} ${mode === 'all' ? 'bg-secondary text-secondary-foreground' : 'border border-border'}`}
            onClick={() => setMode('all')}
          >
            All customers together
          </button>
          <button
            className={`${btn} ${mode === 'each' ? 'bg-secondary text-secondary-foreground' : 'border border-border'}`}
            onClick={() => setMode('each')}
          >
            One page per customer
          </button>
        </div>
        <button className={primary} onClick={() => window.print()}>
          Print
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={withPacked}
            onChange={(e) => setWithPacked(e.target.checked)}
          />
          Include items already packed
        </label>
        {missing > 0 && (
          <p className="text-sm text-amber-800">
            {missing} item{missing === 1 ? ' has' : 's have'} no box size yet, so they show pieces
            only. Set them in “Box sizes”.
          </p>
        )}
      </div>
      {mode === 'all' ? (
        <Sheet title="सभी ऑर्डर" subtitle="All customers" date={date} rows={rowsAll} />
      ) : (
        open
          .filter((o) => withPacked || o.lines.some((l) => !l.packed))
          .map((o) => (
            <div key={o.id} className="break-after-page last:break-after-auto">
              <Sheet
                title={o.customer}
                subtitle={o.note}
                date={date}
                rows={packingRows([o], boxSizes, !withPacked)}
              />
            </div>
          ))
      )}
    </div>
  );
}

function Sheet({
  title,
  subtitle,
  date,
  rows,
}: {
  title: string;
  subtitle?: string;
  date: string;
  rows: ReturnType<typeof packingRows>;
}) {
  const totalKg = rows.reduce((a, r) => a + (r.kg ?? 0), 0);
  const groups = CATEGORY_ORDER.map((c) => ({
    c,
    rows: rows.filter((r) => r.sku.category === c),
  })).filter((g) => g.rows.length);
  return (
    <section className="mb-8 bg-white text-black print:mb-0">
      <header className="mb-4 border-b-4 border-black pb-3">
        <p className="text-sm font-medium">पैकिंग सूची · Packing list · {niceDate(date)}</p>
        <h2 className="text-4xl font-bold leading-tight">{title}</h2>
        {subtitle && <p className="text-xl">{subtitle}</p>}
      </header>
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-black text-left text-lg">
            <th className="py-2 pr-3">माल (Item)</th>
            <th className="px-3 py-2 text-right">ऑर्डर (Ordered)</th>
            <th className="px-3 py-2 text-right">बॉक्स (Boxes)</th>
            <th className="py-2 pl-3 text-right">खुले नग (Loose)</th>
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.c} className="break-inside-avoid">
            <tr>
              <td colSpan={4} className="bg-gray-200 px-2 py-1 text-xl font-bold">
                {g.rows[0].sku.category_hi}
              </td>
            </tr>
            {g.rows.map((r) => (
              <tr key={r.sku.code} className="border-b border-gray-400 align-middle">
                <td className="py-2 pr-3">
                  <span className="block text-3xl font-bold leading-snug">{r.sku.name_hi}</span>
                  <span className="block text-sm text-gray-700">{r.sku.name_en}</span>
                </td>
                <td className="px-3 text-right text-3xl font-bold tabular-nums">{r.ordered}</td>
                <td className="px-3 text-right text-4xl font-bold tabular-nums">
                  {r.split.known ? fI(r.split.boxes ?? 0) : r.rawBoxes ? fI(r.rawBoxes) : '—'}
                </td>
                <td className="pl-3 text-right text-4xl font-bold tabular-nums">
                  {r.split.known ? fI(r.split.loose) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <p className="mt-3 text-lg">
        कुल वज़न (Total weight): <b>{fI(Math.round(totalKg * 10) / 10)} kg</b>
        <span className="text-sm text-gray-600"> · pack-size items only</span>
      </p>
    </section>
  );
}

/* ---------------------------------------------------------------- Tally file */

function TallyTab({
  date,
  orders,
  setup,
  reload,
}: {
  date: string;
  orders: Stored[];
  setup: Setup | null;
  reload: () => Promise<void>;
}) {
  const [email, setEmail] = useState(setup?.tallyEmail ?? '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const drafts = orders.filter((o) => o.status !== 'final').length;
  const lineCount = orders.reduce((a, o) => a + o.lines.length, 0);

  async function saveEmail() {
    try {
      await api('/api/admin/orders/setup', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tallyEmail: email }),
      });
      setMsg('Email address saved.');
      await reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save.');
    }
  }
  async function send() {
    setBusy(true);
    setMsg('');
    try {
      const r = await post('/api/admin/orders/email', { date, to: email });
      setMsg(`Sent to ${String(r.to)}.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not send.');
    } finally {
      setBusy(false);
    }
  }
  const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Orders for Tally: ${date}`)}&body=${encodeURIComponent('Attach the downloaded file orders-' + date + '-for-tally.csv, then send.')}`;

  if (!orders.length)
    return (
      <p className="text-sm text-muted-foreground">There are no orders on {niceDate(date)}.</p>
    );
  return (
    <section className="max-w-2xl space-y-5">
      <p className="text-sm">
        {orders.length} order{orders.length === 1 ? '' : 's'}, {lineCount} item line
        {lineCount === 1 ? '' : 's'}. Item names are written exactly as they are in Tally.
      </p>
      {drafts > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          {drafts} order{drafts === 1 ? ' is' : 's are'} still a draft. Mark them final in “Enter
          orders” once they are checked.
        </p>
      )}
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="font-headline text-lg font-bold">1. Download</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          A CSV file that opens in Excel. One row per customer and item.
        </p>
        <a
          className={`${primary} mt-3 inline-block`}
          href={`/api/admin/orders/export?date=${date}`}
        >
          Download file for Tally
        </a>
      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="font-headline text-lg font-bold">2. Email it</h3>
        <label className="mt-2 block text-sm">
          <span className="mb-1 block">Tally person’s email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${field} w-full`}
            placeholder="name@example.com"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={ghost} onClick={saveEmail}>
            Save address
          </button>
          {setup?.emailConfigured ? (
            <button className={primary} disabled={busy || !email} onClick={send}>
              Email the file
            </button>
          ) : (
            <a
              className={`${primary} ${email ? '' : 'pointer-events-none opacity-50'}`}
              href={mailto}
            >
              Open my email app
            </a>
          )}
        </div>
        {!setup?.emailConfigured && (
          <p className="mt-2 text-xs text-muted-foreground">
            Sending from this page is not switched on yet, so this opens your own email app.
            Download the file first and attach it.
          </p>
        )}
        {msg && (
          <p role="status" className="mt-2 text-sm">
            {msg}
          </p>
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Box sizes */

function BoxesTab({ setup, reload }: { setup: Setup; reload: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [sizes, setSizes] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(setup.boxSizes).map(([k, v]) => [k, String(v)]))
  );
  const [filter, setFilter] = useState('');
  const [newPw, setNewPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const shown = SKUS.filter(
    (s) =>
      !filter.trim() ||
      s.name_en.toLowerCase().includes(filter.trim().toLowerCase()) ||
      s.name_hi.includes(filter.trim())
  );

  async function save() {
    setBusy(true);
    setMsg('');
    try {
      await post('/api/admin/orders/boxes', { password, newPassword: newPw || undefined, sizes });
      setMsg('Saved.');
      setNewPw('');
      await reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  if (!unlocked)
    return (
      <section className="max-w-md rounded-xl border border-border bg-card p-5">
        <h2 className="font-headline text-lg font-bold">
          {setup.hasPassword ? 'Box sizes are locked' : 'Set a box password'}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {setup.hasPassword
            ? 'Enter the box password to change how many pieces go in a box.'
            : 'Choose a password. Only people who know it can change box sizes. Everyone can still see the packing sheet.'}
        </p>
        <label className="mt-3 block text-sm">
          <span className="mb-1 block">
            {setup.hasPassword ? 'Box password' : 'New box password (6 or more characters)'}
          </span>
          <input
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${field} w-full`}
          />
        </label>
        <button
          className={`${primary} mt-3`}
          disabled={password.length < (setup.hasPassword ? 1 : 6)}
          onClick={() => setUnlocked(true)}
        >
          {setup.hasPassword ? 'Unlock' : 'Continue'}
        </button>
        <p className="mt-2 text-xs text-muted-foreground">The password is checked when you save.</p>
      </section>
    );

  return (
    <section>
      <p className="mb-3 text-sm text-muted-foreground">
        Pieces per box for each item. Leave blank if it is not packed in boxes.{' '}
        {Object.keys(setup.boxSizes).length} of {SKUS.length} are set.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search item"
          aria-label="Search item"
          className={`${field} w-64`}
        />
        <button className={primary} disabled={busy} onClick={save}>
          Save box sizes
        </button>
        <label className="text-sm">
          <span className="mr-2">Change the password (optional)</span>
          <input
            type="password"
            autoComplete="new-password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            className={`${field} w-48`}
          />
        </label>
      </div>
      {msg && (
        <p role="status" className="mb-3 text-sm">
          {msg}
        </p>
      )}
      <div className="max-h-[560px] overflow-y-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="px-3 py-2 text-left">Item</th>
              <th className="px-3 py-2 text-left">Pack</th>
              <th className="px-3 py-2 text-right">Pieces per box</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.code} className="border-b border-border">
                <td className="px-3 py-2">
                  <span className="block font-semibold">{s.name_hi}</span>
                  <span className="block text-xs text-muted-foreground">{s.name_en}</span>
                </td>
                <td className="px-3 py-2">{s.pack || '—'}</td>
                <td className="px-3 py-2 text-right">
                  <input
                    type="number"
                    min={0}
                    value={sizes[s.code] ?? ''}
                    onChange={(e) => setSizes({ ...sizes, [s.code]: e.target.value })}
                    aria-label={`Pieces per box for ${s.name_en}`}
                    className={`${field} w-24 text-right`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
