'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function SalesUpload({ note }: { note: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/sales', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: await file.text(),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Upload failed.');
      setMsg('Saved. Loading the dashboard…');
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5 print:hidden">
      <h2 className="font-headline text-lg font-bold">Dashboard data</h2>
      <p className="mt-1 text-sm text-muted-foreground">{note}</p>
      <label className="mt-3 block text-sm">
        <span className="mb-1 block">
          Upload a dashboard data file (.json) to replace the figures
        </span>
        <input
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </label>
      {msg && (
        <p role="status" className="mt-2 text-sm">
          {msg}
        </p>
      )}
    </section>
  );
}
