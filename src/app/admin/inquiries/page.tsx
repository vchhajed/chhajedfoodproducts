'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

type Inquiry = {
  id: number;
  created_at: string;
  full_name: string;
  company: string;
  email: string;
  phone: string;
  product: string;
  inquiry_type: string;
  message: string;
};

export default function InquiriesPage() {
  const [items, setItems] = useState<Inquiry[]>([]),
    [page, setPage] = useState(0),
    [more, setMore] = useState(false);
  const [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/admin/inquiries?page=${page}`, { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Could not load inquiries.');
        if (active) {
          setItems(data.inquiries);
          setMore(data.hasMore);
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);
  return (
    <main className="max-w-6xl mx-auto px-4 py-8 font-body">
      <nav className="flex gap-5 mb-6 text-sm">
        <Link href="/admin" className="underline">
          Products
        </Link>
        <Link href="/admin/parties" className="underline">
          Parties & coverage
        </Link>
        <Link href="/admin/growth" className="underline">
          Product visibility & integrations
        </Link>
      </nav>
      <h1 className="font-headline text-3xl mb-5">Product & business enquiries</h1>
      {loading && <p role="status">Loading…</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!loading && !error && !items.length && <p>No enquiries on this page.</p>}
      {!error &&
        items.map((item) => (
          <article key={item.id} className="border-b border-border py-5 space-y-2">
            <h2 className="font-semibold">
              {item.product || item.inquiry_type} — {item.full_name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {new Date(item.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
              · {item.company}
            </p>
            <p>
              {item.email} · {item.phone}
            </p>
            <p className="whitespace-pre-line">{item.message}</p>
          </article>
        ))}
      <div className="flex gap-5 mt-6">
        <button
          disabled={page === 0 || loading}
          onClick={() => setPage(page - 1)}
          className="underline disabled:opacity-50"
        >
          Previous
        </button>
        <span>Page {page + 1}</span>
        <button
          disabled={!more || loading}
          onClick={() => setPage(page + 1)}
          className="underline disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </main>
  );
}
