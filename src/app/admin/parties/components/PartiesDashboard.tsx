'use client';

import { useEffect, useMemo, useState } from 'react';
import { partiesFromCsv, type PartyRecord } from '@/lib/parties';
import CoverageMap from './CoverageMap';

const CONFLICTS = '__conflicts__';

export default function PartiesDashboard() {
  const [parties, setParties] = useState<PartyRecord[]>([]);
  const [preview, setPreview] = useState<PartyRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [group, setGroup] = useState('');
  const [state, setState] = useState('');
  const [owner, setOwner] = useState('');
  const [debtors, setDebtors] = useState('');
  const [query, setQuery] = useState('');
  const [areaQuery, setAreaQuery] = useState('');
  const [page, setPage] = useState(0);
  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/parties', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load parties.');
      setParties(data.parties);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    setPage(0);
  }, [query, areaQuery, group, state, owner, debtors]);
  const groups = Array.from(new Set(parties.map((p) => p.salesGroup))).sort();
  const owners = Array.from(new Set(parties.map((p) => p.owner))).sort();
  const isConflict = (p: PartyRecord) => p.ownerStatus.toUpperCase().startsWith('CONFLICT');
  const conflictCount = parties.filter(isConflict).length;
  const states = Array.from(new Set(parties.map((p) => p.state || 'State not established'))).sort();
  const visible = useMemo(
    () =>
      parties.filter(
        (p) =>
          (!group || p.salesGroup === group) &&
          (!state || (p.state || 'State not established') === state) &&
          (!owner || (owner === CONFLICTS ? isConflict(p) : p.owner === owner)) &&
          (!debtors ||
            (debtors === 'in' && p.inDebtors) ||
            (debtors === 'out' && !p.inDebtors) ||
            (debtors === 'nogstin' && p.inDebtors && !p.gstin)) &&
          (!query || `${p.name} ${p.id}`.toLowerCase().includes(query.toLowerCase())) &&
          (!areaQuery ||
            `${p.area} ${p.state}`.toLowerCase().includes(areaQuery.trim().toLowerCase()))
      ),
    [parties, group, state, owner, debtors, query, areaQuery]
  );
  const stateCounts = Array.from(
    visible.reduce(
      (m, p) =>
        m.set(
          p.state || 'State not established',
          (m.get(p.state || 'State not established') || 0) + 1
        ),
      new Map<string, number>()
    )
  ).sort((a, b) => b[1] - a[1]);
  const maxCount = Math.max(1, ...stateCounts.map(([, n]) => n));
  const input = 'px-3 py-2 rounded-lg border border-border bg-background text-foreground';
  async function importPreview() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/parties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parties: preview }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed.');
      setPreview([]);
      await load();
      setNotice(
        `${data.imported} party records imported. Existing IDs were updated; other records were retained.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <h1 className="font-headline text-3xl mb-3">Parties & coverage</h1>
      <p className="text-muted-foreground mb-6">
        Private buyer database. Keep LOCAL, Dhiraj Jain and Dhiraj Kagrecha distinct until
        confirmed. Register entries are activity counts, not revenue or market demand.
      </p>
      <section className="border border-border rounded-xl p-5 mb-8 space-y-3">
        <h2 className="font-headline text-xl">Import reconciled parties</h2>
        <p className="text-sm text-muted-foreground">
          Export the “Register aliases” tab from the party database as CSV. Add State, Area,
          Latitude and Longitude columns when verified. Missing states and coordinates remain
          unknown. Import updates existing Party IDs; it does not delete records.
        </p>
        <label className="block">
          Choose CSV{' '}
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={saving}
            className="block mt-2 max-w-full"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setPreview([]);
              setNotice('');
              setError('');
              if (f) {
                try {
                  if (f.size > 1_000_000) throw new Error('CSV must be under 1 MB.');
                  setPreview(partiesFromCsv(await f.text()));
                } catch (err) {
                  setError((err as Error).message);
                }
              }
              e.target.value = '';
            }}
          />
        </label>
        {!!preview.length && (
          <div>
            <p>
              {preview.length} records ready · {preview.filter((p) => p.latitude !== null).length}{' '}
              with coordinates · {preview.filter((p) => !p.state).length} without a state ·{' '}
              {preview.filter((p) => p.inDebtors).length} in debtors list ·{' '}
              {preview.filter((p) => p.gstin).length} with GSTIN.
            </p>
            <p className="text-sm">
              First record: {preview[0].id} — {preview[0].name} — {preview[0].salesGroup}
            </p>
            <button
              disabled={saving}
              onClick={importPreview}
              className="mt-3 px-4 py-2 bg-primary text-primary-foreground rounded-lg"
            >
              {saving ? 'Importing…' : 'Import these records'}
            </button>
            <button disabled={saving} className="ml-4 underline" onClick={() => setPreview([])}>
              Cancel
            </button>
          </div>
        )}
      </section>
      {error && (
        <p role="alert" className="text-destructive mb-4">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-4">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap gap-3 mb-5">
        <label>
          Party search
          <input
            className={`${input} block`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          Area search
          <input
            className={`${input} block`}
            placeholder="Town, locality or state"
            value={areaQuery}
            onChange={(e) => setAreaQuery(e.target.value)}
          />
        </label>
        <label>
          Party owner
          <select
            className={`${input} block`}
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
          >
            <option value="">All owners</option>
            {owners.map((o) => (
              <option key={o} value={o}>
                {o === 'Unassigned' ? 'Unassigned (no owner evidence)' : o}
              </option>
            ))}
            {conflictCount > 0 && (
              <option value={CONFLICTS}>Owner conflicts ({conflictCount})</option>
            )}
          </select>
        </label>
        <label>
          Debtors list
          <select
            className={`${input} block`}
            value={debtors}
            onChange={(e) => setDebtors(e.target.value)}
          >
            <option value="">All parties</option>
            <option value="in">
              In debtors list ({parties.filter((p) => p.inDebtors).length})
            </option>
            <option value="nogstin">
              In debtors list, GSTIN missing (
              {parties.filter((p) => p.inDebtors && !p.gstin).length})
            </option>
            <option value="out">Not in debtors list</option>
          </select>
        </label>
        <label>
          Sales group
          <select
            className={`${input} block`}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="">All groups</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label>
          State
          <select
            className={`${input} block`}
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">All states</option>
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className={`${input} self-end`} onClick={load} disabled={loading}>
          Refresh
        </button>
        {(query || areaQuery || group || state || owner || debtors) && (
          <button
            className={`${input} self-end`}
            onClick={() => {
              setQuery('');
              setAreaQuery('');
              setGroup('');
              setState('');
              setOwner('');
              setDebtors('');
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <p className="mb-5" aria-live="polite">
        {loading
          ? 'Loading…'
          : `${visible.length} parties · ${visible.reduce((n, p) => n + p.registerEntries, 0)} register entries · ${visible.filter((p) => p.latitude === null).length} without map coordinates`}
      </p>
      <CoverageMap parties={visible} />
      <section className="my-8">
        <h2 className="font-headline text-xl mb-4">Parties by state</h2>
        {stateCounts.map(([s, n]) => (
          <div
            key={s}
            className="grid grid-cols-[minmax(130px,1fr)_2fr_40px] items-center gap-4 py-2"
          >
            <span>{s}</span>
            <div className="bg-muted h-3">
              <div className="bg-primary h-3" style={{ width: `${(n / maxCount) * 100}%` }} />
            </div>
            <span className="text-right tabular-nums">{n}</span>
          </div>
        ))}
      </section>
      {!loading && !parties.length && !error && (
        <p className="my-8">
          No parties imported yet. Import the reconciled CSV to populate this view.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-border">
              <th className="p-3">Party</th>
              <th className="p-3">Sales group</th>
              <th className="p-3">State / area</th>
              <th className="p-3">Entries</th>
              <th className="p-3">Owner evidence</th>
              <th className="p-3">GSTIN</th>
              <th className="p-3">Debtors sales person</th>
              <th className="p-3">Buyer address (debtors list)</th>
            </tr>
          </thead>
          <tbody>
            {visible.slice(page * 20, page * 20 + 20).map((p) => (
              <tr key={p.id} className="border-b border-border">
                <td className="p-3">
                  {p.name}
                  <div className="text-muted-foreground">{p.id}</div>
                </td>
                <td className="p-3">{p.salesGroup}</td>
                <td className="p-3">
                  {p.state || 'State not established'}
                  <div>{p.area}</div>
                </td>
                <td className="p-3 tabular-nums">{p.registerEntries}</td>
                <td className="p-3">
                  {p.owner}
                  <div className="text-muted-foreground">{p.ownerStatus}</div>
                  <div>{p.sourceNote}</div>
                </td>
                <td className="p-3 whitespace-nowrap">
                  {p.gstin ? (
                    <span className="font-mono text-xs">{p.gstin}</span>
                  ) : (
                    <span className="text-muted-foreground">{p.inDebtors ? 'Missing' : '—'}</span>
                  )}
                </td>
                <td className="p-3">
                  {p.debtorSalesPerson || <span className="text-muted-foreground">—</span>}
                  {!p.inDebtors && (
                    <div className="text-xs text-muted-foreground">Not in debtors list</div>
                  )}
                </td>
                <td className="p-3 min-w-[16rem] max-w-xs">
                  {p.buyerAddress || <span className="text-muted-foreground">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-5 items-center my-5">
        <button className={input} disabled={page === 0} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <span>
          {visible.length
            ? `${page * 20 + 1}–${Math.min(visible.length, page * 20 + 20)} of ${visible.length}`
            : 'No matching records'}
        </span>
        <button
          className={input}
          disabled={(page + 1) * 20 >= visible.length}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </>
  );
}
