'use client';

import { useState } from 'react';
import { changeMyPassword } from '@/lib/adminClient';
import PageHeader from '../components/PageHeader';
import { errorCls, inputCls, labelCls, primaryBtn } from '../components/AuthCard';

export default function AccountPage() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone(false);
    if (next !== again) return setError('The two new passwords do not match.');
    setBusy(true);
    try {
      await changeMyPassword(current, next);
      setCurrent('');
      setNext('');
      setAgain('');
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="My account"
        description="Change your password. Other devices are signed out when you do."
      />
      <form
        onSubmit={submit}
        className="max-w-md space-y-4 rounded-xl border border-border bg-card p-6"
      >
        <div>
          <label htmlFor="cur" className={labelCls}>
            Current password
          </label>
          <input
            id="cur"
            type="password"
            required
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="new" className={labelCls}>
            New password
          </label>
          <input
            id="new"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className={inputCls}
          />
          <p className="mt-1 text-xs text-muted-foreground">At least 10 characters.</p>
        </div>
        <div>
          <label htmlFor="again" className={labelCls}>
            Confirm new password
          </label>
          <input
            id="again"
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
        {done && (
          <p role="status" className="text-sm text-success">
            Password changed.
          </p>
        )}
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
        <p className="text-xs text-muted-foreground">
          The owner login&apos;s password is set in the server settings, not here.
        </p>
      </form>
    </>
  );
}
