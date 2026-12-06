'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { login } from '@/lib/adminClient';
import AuthCard, { errorCls, inputCls, labelCls, primaryBtn } from '../components/AuthCard';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') || '/admin';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username, password);
      router.replace(next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin');
      router.refresh();
    } catch (err) {
      setError((err as Error).message || 'Sign in failed.');
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Sign in" subtitle="Use your email and password to open the admin portal.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="username" className={labelCls}>
            Email
          </label>
          <input
            id="username"
            type="text"
            required
            autoComplete="username"
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="password" className={labelCls}>
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputCls}
          />
        </div>
        {error && (
          <p role="alert" className={errorCls}>
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="text-xs font-body text-muted-foreground text-center">
          Forgot your password? Ask an administrator for a new invitation link.
        </p>
      </form>
    </AuthCard>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
