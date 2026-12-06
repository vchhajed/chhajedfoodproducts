'use client';

import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';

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
    <>
      <PageHeader
        title="Enquiries"
        description="Product, sample and business enquiries saved from the website, newest first."
      />
      {loading && <p role="status">Loading…</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!loading && !error && !items.length && (
        <p className="rounded-xl border border-border bg-card p-6 text-muted-foreground">
          No enquiries on this page.
        </p>
      )}
      <div className="space-y-4">
        {!error &&
          items.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-border bg-card p-5 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-semibold text-foreground">
                  {item.product || item.inquiry_type} — {item.full_name}
                </h2>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                  {item.inquiry_type}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {new Date(item.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}{' '}
                IST{item.company ? ` · ${item.company}` : ''}
              </p>
              <p className="text-sm">
                <a className="underline" href={`mailto:${item.email}`}>
                  {item.email}
                </a>{' '}
                · {item.phone}
              </p>
              <p className="whitespace-pre-line text-sm">{item.message}</p>
            </article>
          ))}
      </div>
      <div className="flex gap-3 items-center mt-6 text-sm">
        <button
          disabled={page === 0 || loading}
          onClick={() => setPage(page - 1)}
          className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-50"
        >
          Previous
        </button>
        <span>Page {page + 1}</span>
        <button
          disabled={!more || loading}
          onClick={() => setPage(page + 1)}
          className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </>
  );
}
