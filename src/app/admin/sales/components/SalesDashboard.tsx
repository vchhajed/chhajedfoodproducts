'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type Monthly = {
  month: string;
  invoices: number;
  customers: number;
  taxable_sales: number;
  kg: number;
  working_days: number;
};
type Daily = { date: string; weekday: string; invoices: number; total_kg: number; avg7: number };
type Sku = {
  sku: string;
  category: string;
  pack: string;
  kg: number;
  sales: number;
  share: number;
  abc: 'A' | 'B' | 'C';
  customers: number;
  sep_sales: number;
  oct_sales: number;
  nov_sales: number;
  nov_vs_sep: number | null;
};
type CatMonth = { category: string; month: string; sales: number; kg: number };
type Plan = {
  category: string;
  sep_kg: number;
  oct_kg: number;
  nov_kg: number;
  forecast_kg: number;
  planned_kg: number;
  kg_per_working_day: number;
};
type PlanProduct = {
  product: string;
  category: string;
  sep_kg: number;
  oct_kg: number;
  nov_kg: number;
  forecast_kg: number;
  planned_kg: number;
};
type Customer = { customer: string; sales: number; kg: number; invoices: number; skus: number };
type Weekday = { weekday: string; avg_kg: number };

export interface SalesData {
  monthly: Monthly[];
  daily: Daily[];
  sku: Sku[];
  categoryMonth: CatMonth[];
  plan: Plan[];
  planProducts: PlanProduct[];
  customers: Customer[];
  weekday: Weekday[];
}

const C = { sales: '#b45309', kg: '#0f766e', alt: '#4338ca', muted: '#a8a29e' };
const MONTHS = ['Sep-2026', 'Oct-2026', 'Nov-2026'];
const MONTH_COLORS = ['#b45309', '#0f766e', '#4338ca'];
const fI = (v: number) => Math.round(v).toLocaleString('en-IN');
const fL = (v: number) => `₹${(v / 1e5).toFixed(1)} L`;
const fP = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(0)}%`;
const short = (m: string) => m.replace('-2026', '');

function Card({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 min-w-0">
      <h2 className="font-headline text-lg font-bold text-foreground">{title}</h2>
      {note && <p className="mt-1 mb-3 text-xs text-muted-foreground">{note}</p>}
      {!note && <div className="mb-3" />}
      {children}
    </section>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="font-headline text-3xl font-bold tabular-nums text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            {head.map((h, i) => (
              <th
                key={h}
                className={`px-2 py-2 font-medium whitespace-nowrap ${i ? 'text-right' : 'text-left'}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
const td = 'px-2 py-2 text-right whitespace-nowrap border-b border-border';
const tdFirst = 'px-2 py-2 text-left border-b border-border min-w-[200px]';

export default function SalesDashboard({ data }: { data: SalesData }) {
  const { monthly, daily, sku, categoryMonth, plan, planProducts, customers, weekday } = data;
  const [batch, setBatch] = useState<Record<string, number>>({
    Chatni: 500,
    Dip: 500,
    'Sweet Coconut': 500,
    'Coconut Flakes': 500,
    Syrup: 500,
    Other: 100,
  });
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const totals = useMemo(() => {
    const s = (k: keyof Monthly) => monthly.reduce((a, r) => a + Number(r[k]), 0);
    return {
      sales: s('taxable_sales'),
      kg: s('kg'),
      invoices: s('invoices'),
      kgPerDay: s('kg') / s('working_days'),
    };
  }, [monthly]);
  const peak = monthly.reduce((a, b) => (b.taxable_sales > a.taxable_sales ? b : a));
  const oct = monthly.find((m) => m.month === 'Oct-2026');
  const nov = monthly.find((m) => m.month === 'Nov-2026');
  const novChange = oct && nov ? nov.taxable_sales / oct.taxable_sales - 1 : 0;

  const catRows = useMemo(() => {
    const cats = Array.from(new Set(categoryMonth.map((r) => r.category))).filter(
      (c) => c !== 'Other'
    );
    return cats.map((c) => {
      const row: Record<string, number | string> = { category: c };
      MONTHS.forEach((m) => {
        row[m] = categoryMonth.find((r) => r.category === c && r.month === m)?.kg ?? 0;
      });
      return row;
    });
  }, [categoryMonth]);

  const skuRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? sku.filter((r) => r.sku.toLowerCase().includes(q)) : sku;
    return q || showAll ? list : list.slice(0, 20);
  }, [sku, query, showAll]);

  const batches = (kg: number, category: string) => {
    const b = batch[category];
    return b > 0 ? fI(Math.ceil(kg / b)) : '—';
  };
  const tick = { fontSize: 11, fill: '#78716c' };

  return (
    <div className="space-y-6">
      <p className="text-lg text-foreground">
        Taxable sales peaked in <b>{short(peak.month)}</b> at <b>{fL(peak.taxable_sales)}</b>, and{' '}
        <b>
          {novChange < 0 ? 'fell' : 'rose'} {Math.abs(novChange * 100).toFixed(0)}%
        </b>{' '}
        in November.
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Taxable sales, Sep to Nov" value={fL(totals.sales)} />
        <Tile label="Kg billed, Sep to Nov" value={fI(totals.kg)} />
        <Tile label="Kg per working day (Mon to Sat)" value={fI(totals.kgPerDay)} />
        <Tile label="Invoices" value={fI(totals.invoices)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Taxable sales by month">
          <div role="img" aria-label="Taxable sales by month" className="h-56">
            <ResponsiveContainer>
              <BarChart data={monthly.map((m) => ({ ...m, label: short(m.month) }))}>
                <CartesianGrid vertical={false} stroke="#e7e5e4" />
                <XAxis dataKey="label" tick={tick} />
                <YAxis tick={tick} tickFormatter={(v) => `${v / 1e5}L`} width={44} />
                <Tooltip formatter={(v: number) => [fL(v), 'Taxable sales']} />
                <Bar
                  dataKey="taxable_sales"
                  fill={C.sales}
                  radius={[4, 4, 0, 0]}
                  label={{ position: 'top', fontSize: 11, formatter: (v: number) => fL(v) }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Kg billed by month">
          <div role="img" aria-label="Kg billed by month" className="h-56">
            <ResponsiveContainer>
              <BarChart data={monthly.map((m) => ({ ...m, label: short(m.month) }))}>
                <CartesianGrid vertical={false} stroke="#e7e5e4" />
                <XAxis dataKey="label" tick={tick} />
                <YAxis tick={tick} tickFormatter={(v) => `${v / 1000}k`} width={44} />
                <Tooltip formatter={(v: number) => [`${fI(v)} kg`, 'Billed']} />
                <Bar
                  dataKey="kg"
                  fill={C.kg}
                  radius={[4, 4, 0, 0]}
                  label={{ position: 'top', fontSize: 11, formatter: (v: number) => `${fI(v)} kg` }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card
        title="Kg billed each day"
        note="Bars are daily kg, the line is the 7-day average. Grey bars are Sundays."
      >
        <div role="img" aria-label="Daily kg billed with 7-day average" className="h-72">
          <ResponsiveContainer>
            <ComposedChart data={daily}>
              <CartesianGrid vertical={false} stroke="#e7e5e4" />
              <XAxis
                dataKey="date"
                tick={tick}
                interval={0}
                tickFormatter={(d: string) =>
                  d.endsWith('-01')
                    ? new Date(d + 'T00:00:00Z').toLocaleString('en-GB', {
                        month: 'short',
                        timeZone: 'UTC',
                      })
                    : ''
                }
              />
              <YAxis tick={tick} tickFormatter={(v) => fI(v)} width={48} />
              <Tooltip
                labelFormatter={(d: string) =>
                  new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    timeZone: 'UTC',
                  })
                }
                formatter={(v: number, n: string) => [
                  `${fI(v)} kg`,
                  n === 'total_kg' ? 'Billed' : '7-day average',
                ]}
              />
              <Bar dataKey="total_kg">
                {daily.map((d) => (
                  <Cell key={d.date} fill={d.weekday === 'Sun' ? C.muted : C.sales} />
                ))}
              </Bar>
              <Line dataKey="avg7" stroke={C.kg} strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Average kg by weekday">
          <div role="img" aria-label="Average kg billed by weekday" className="h-56">
            <ResponsiveContainer>
              <BarChart data={weekday}>
                <CartesianGrid vertical={false} stroke="#e7e5e4" />
                <XAxis dataKey="weekday" tick={tick} />
                <YAxis tick={tick} tickFormatter={(v) => fI(v)} width={48} />
                <Tooltip formatter={(v: number) => [`${fI(v)} kg`, 'Average']} />
                <Bar
                  dataKey="avg_kg"
                  radius={[4, 4, 0, 0]}
                  label={{ position: 'top', fontSize: 11, formatter: (v: number) => fI(v) }}
                >
                  {weekday.map((d) => (
                    <Cell key={d.weekday} fill={d.weekday === 'Sun' ? C.muted : C.alt} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Kg by category and month">
          <div
            role="img"
            aria-label="Kg billed by category for September, October and November"
            className="h-56"
          >
            <ResponsiveContainer>
              <BarChart data={catRows}>
                <CartesianGrid vertical={false} stroke="#e7e5e4" />
                <XAxis dataKey="category" tick={tick} />
                <YAxis tick={tick} tickFormatter={(v) => `${v / 1000}k`} width={44} />
                <Tooltip formatter={(v: number, n: string) => [`${fI(v)} kg`, short(n)]} />
                <Legend formatter={short} />
                {MONTHS.map((m, i) => (
                  <Bar key={m} dataKey={m} fill={MONTH_COLORS[i]} radius={[3, 3, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card
        title="Production plan for December"
        note="Forecast is September 20%, October 30% and November 50% of billed kg. Planned kg adds a 10% buffer. Batch sizes start at 500 kg as placeholders: type your real batch size for each category."
      >
        <Table
          head={[
            'Category',
            'Sep kg',
            'Oct kg',
            'Nov kg',
            'Forecast kg',
            'Planned kg',
            'Kg per working day',
            'Batch size (kg)',
            'Batches',
          ]}
        >
          {plan.map((r) => (
            <tr key={r.category}>
              <td className={tdFirst}>{r.category}</td>
              <td className={td}>{fI(r.sep_kg)}</td>
              <td className={td}>{fI(r.oct_kg)}</td>
              <td className={td}>{fI(r.nov_kg)}</td>
              <td className={td}>{fI(r.forecast_kg)}</td>
              <td className={td}>{fI(r.planned_kg)}</td>
              <td className={td}>{fI(r.kg_per_working_day)}</td>
              <td className={td}>
                <input
                  type="number"
                  min={1}
                  value={batch[r.category] ?? ''}
                  aria-label={`Batch size in kg for ${r.category}`}
                  onChange={(e) => setBatch({ ...batch, [r.category]: Number(e.target.value) })}
                  className="w-24 rounded-md border border-border bg-background px-2 py-1 text-right"
                />
              </td>
              <td className={`${td} font-semibold`}>{batches(r.planned_kg, r.category)}</td>
            </tr>
          ))}
        </Table>
        <h3 className="mt-6 mb-2 text-sm font-semibold text-foreground">
          Top products to make (all pack sizes)
        </h3>
        <Table
          head={[
            'Product',
            'Category',
            'Sep kg',
            'Oct kg',
            'Nov kg',
            'Forecast kg',
            'Planned kg',
            'Batches',
          ]}
        >
          {planProducts.slice(0, 15).map((r) => (
            <tr key={r.product}>
              <td className={tdFirst}>{r.product}</td>
              <td className={td}>{r.category}</td>
              <td className={td}>{fI(r.sep_kg)}</td>
              <td className={td}>{fI(r.oct_kg)}</td>
              <td className={td}>{fI(r.nov_kg)}</td>
              <td className={td}>{fI(r.forecast_kg)}</td>
              <td className={td}>{fI(r.planned_kg)}</td>
              <td className={`${td} font-semibold`}>{batches(r.planned_kg, r.category)}</td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-xs text-muted-foreground">
          Batches = planned kg divided by batch size, rounded up. Product rows use the batch size of
          their category.
        </p>
      </Card>

      <Card
        title={`SKU sales (${sku.length} SKUs)`}
        note="A = SKUs making up the first 80% of sales, B = next 15%, C = last 5%."
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SKU"
            aria-label="Search SKU"
            className="w-64 rounded-md border border-border bg-background px-3 py-1.5 text-sm"
          />
          {!query && (
            <button
              type="button"
              onClick={() => setShowAll(!showAll)}
              className="text-sm underline"
            >
              {showAll ? 'Show top 20' : `Show all ${sku.length}`}
            </button>
          )}
        </div>
        <div className={showAll || query ? 'max-h-[520px] overflow-y-auto' : ''}>
          <Table
            head={[
              'SKU',
              'Category',
              'Class',
              'Kg',
              'Sales',
              'Share',
              'Sep',
              'Oct',
              'Nov',
              'Nov vs Sep',
            ]}
          >
            {skuRows.map((r) => (
              <tr key={r.sku}>
                <td className={tdFirst}>{r.sku}</td>
                <td className={td}>{r.category}</td>
                <td className={td}>{r.abc}</td>
                <td className={td}>{fI(r.kg)}</td>
                <td className={td}>{fL(r.sales)}</td>
                <td className={td}>{(r.share * 100).toFixed(1)}%</td>
                <td className={td}>{fL(r.sep_sales)}</td>
                <td className={td}>{fL(r.oct_sales)}</td>
                <td className={td}>{fL(r.nov_sales)}</td>
                <td
                  className={`${td} ${r.nov_vs_sep == null ? '' : r.nov_vs_sep >= 0 ? 'text-green-700' : 'text-red-700'}`}
                >
                  {r.nov_vs_sep == null ? '—' : fP(r.nov_vs_sep)}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      </Card>

      <Card title="Top 15 customers">
        <Table head={['Customer', 'Sales', 'Kg', 'Invoices', 'SKUs']}>
          {customers.map((r) => (
            <tr key={r.customer}>
              <td className={tdFirst}>{r.customer}</td>
              <td className={td}>{fL(r.sales)}</td>
              <td className={td}>{fI(r.kg)}</td>
              <td className={td}>{fI(r.invoices)}</td>
              <td className={td}>{fI(r.skus)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <p className="text-xs text-muted-foreground">
        Sweet Coconut has no pack size in Tally, so 1 unit is counted as 1 kg. Syrup litres are
        counted as kg. Figures are a fixed extract of the Sep to Nov 2026 sales registers and do not
        update by themselves.
      </p>
    </div>
  );
}
