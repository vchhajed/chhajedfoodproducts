'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import AuthCard, { errorCls, inputCls, labelCls, primaryBtn } from '../components/AuthCard';

function AcceptForm() {
  const router = useRouter();
  const token = useSearchParams().get('token') || '';
  const [info, setInfo] = useState<{ email: string; name: string } | null>(null);
  const [state, setState] = useState<'checking' | 'ready' | 'invalid'>('checking');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/accept-invite?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const data = await r.json();
        if (active) {
          setInfo(data);
          setState('ready');
        }
      })
      .catch(() => active && setState('invalid'));
    return () => {
      active = false;
    };
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== again) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not set your password.');
      router.replace('/admin');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (state === 'checking')
    return (
      <AuthCard title="Checking invitation…" subtitle="One moment.">
        <span />
      </AuthCard>
    );
  if (state === 'invalid')
    return (
      <AuthCard
        title="Link not valid"
        subtitle="This invitation link is invalid or has expired. Ask an administrator to send you a new one."
      >
        <a href="/admin/login" className={`${primaryBtn} block text-center`}>
          Go to sign in
        </a>
      </AuthCard>
    );
  return (
    <AuthCard
      title="Set your password"
      subtitle={`Welcome${info?.name ? `, ${info.name}` : ''}. Choose a password for ${info?.email}.`}
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="pw" className={labelCls}>
            New password
          </label>
          <input
            id="pw"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputCls}
          />
          <p className="mt-1 text-xs text-muted-foreground">At least 10 characters.</p>
        </div>
        <div>
          <label htmlFor="pw2" className={labelCls}>
            Confirm password
          </label>
          <input
            id="pw2"
            type="password"
            required
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            className={inputCls}
          />
        </div>
        {error && (
          <p role="alert" className={errorCls}>
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? 'Saving…' : 'Set password and sign in'}
        </button>
      </form>
    </AuthCard>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={null}>
      <AcceptForm />
    </Suspense>
  );
}
