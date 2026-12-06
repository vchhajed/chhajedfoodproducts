'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  fetchUsers,
  inviteUser,
  removeAdminUser,
  resetUserPassword,
  updateAdminUser,
  type PublicAdminUser,
} from '@/lib/adminClient';
import { SECTIONS, SECTION_INFO, type Section } from '@/lib/adminSession';
import PageHeader from '../components/PageHeader';
import { errorCls, inputCls, labelCls } from '../components/AuthCard';

const btn =
  'px-3 py-1.5 rounded-lg border border-border text-xs font-cta text-foreground hover:bg-muted disabled:opacity-50';
const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '—';

function AccessPicker({
  isAdmin,
  sections,
  onChange,
  disabled,
}: {
  isAdmin: boolean;
  sections: Section[];
  onChange: (v: { isAdmin: boolean; sections: Section[] }) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className={labelCls}>Access</legend>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={isAdmin}
          onChange={(e) => onChange({ isAdmin: e.target.checked, sections })}
        />
        <span>
          <strong>Administrator</strong>
          <span className="block text-xs text-muted-foreground">
            Every section, and can manage users.
          </span>
        </span>
      </label>
      {!isAdmin &&
        SECTIONS.map((s) => (
          <label key={s} className="flex items-start gap-2 text-sm pl-6">
            <input
              type="checkbox"
              className="mt-1"
              checked={sections.includes(s)}
              onChange={(e) =>
                onChange({
                  isAdmin,
                  sections: e.target.checked ? [...sections, s] : sections.filter((x) => x !== s),
                })
              }
            />
            <span>
              {SECTION_INFO[s].label}
              <span className="block text-xs text-muted-foreground">{SECTION_INFO[s].hint}</span>
            </span>
          </label>
        ))}
    </fieldset>
  );
}

function InviteBox({ link, email, onClose }: { link: string; email: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="rounded-xl border border-primary/40 bg-primary/10 p-4 mb-6">
      <p className="text-sm font-semibold">Invitation link for {email}</p>
      <p className="text-xs text-muted-foreground mb-2">
        Send this to them yourself (WhatsApp or email). It works once, expires in 7 days, and will
        not be shown again.
      </p>
      <div className="flex gap-2">
        <input
          readOnly
          value={link}
          className={`${inputCls} text-xs`}
          onFocus={(e) => e.target.select()}
        />
        <button
          className={btn}
          onClick={async () => {
            await navigator.clipboard?.writeText(link).catch(() => {});
            setCopied(true);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button className={btn} onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

function StatusBadge({ u }: { u: PublicAdminUser }) {
  const styles = {
    active: 'bg-success/15 text-success',
    invited: 'bg-warning/15 text-warning',
    disabled: 'bg-muted text-muted-foreground',
  }[u.status];
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${styles}`}>
      {u.status === 'invited' ? 'Invited' : u.status === 'active' ? 'Active' : 'Disabled'}
    </span>
  );
}

export default function UsersPage() {
  const [users, setUsers] = useState<PublicAdminUser[]>([]);
  const [me, setMe] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [invite, setInvite] = useState<{ link: string; email: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({
    email: '',
    name: '',
    isAdmin: false,
    sections: [] as Section[],
  });
  const [draft, setDraft] = useState<{ isAdmin: boolean; sections: Section[] }>({
    isAdmin: false,
    sections: [],
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchUsers();
      setUsers(data.users);
      setMe(data.currentUid);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(id: string, action: () => Promise<void>) {
    setBusy(id);
    setError('');
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    await run('new', async () => {
      const res = await inviteUser(form);
      setUsers((list) => [...list, res.user]);
      setInvite({ link: res.inviteLink, email: res.user.email });
      setForm({ email: '', name: '', isAdmin: false, sections: [] });
      setAdding(false);
    });
  }

  const replace = (u: PublicAdminUser) =>
    setUsers((list) => list.map((x) => (x.id === u.id ? u : x)));

  return (
    <>
      <PageHeader
        title="Users & access"
        description="Invite people, choose which sections each can open, and switch access off at any time. The owner login set in the server settings is not listed here and always works."
        actions={
          <button
            onClick={() => {
              setAdding(!adding);
              setInvite(null);
            }}
            className="px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-cta font-semibold text-sm hover:bg-primary/90"
          >
            {adding ? 'Cancel' : '+ Invite user'}
          </button>
        }
      />

      {invite && <InviteBox {...invite} onClose={() => setInvite(null)} />}
      {error && (
        <p role="alert" className={`${errorCls} mb-4`}>
          {error}
        </p>
      )}

      {adding && (
        <form
          onSubmit={add}
          className="mb-6 grid gap-4 rounded-xl border border-border bg-card p-5 md:grid-cols-2"
        >
          <div className="space-y-4">
            <div>
              <label htmlFor="em" className={labelCls}>
                Email
              </label>
              <input
                id="em"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="nm" className={labelCls}>
                Name
              </label>
              <input
                id="nm"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <div className="space-y-4">
            <AccessPicker
              isAdmin={form.isAdmin}
              sections={form.sections}
              onChange={(v) => setForm({ ...form, ...v })}
            />
            <button
              type="submit"
              disabled={busy === 'new'}
              className="px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-cta font-semibold text-sm hover:bg-primary/90 disabled:opacity-50"
            >
              {busy === 'new' ? 'Creating…' : 'Create invitation link'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm font-body">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground border-b border-border">
              <th className="px-4 py-3">Person</th>
              <th className="px-4 py-3">Access</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 hidden md:table-cell">Last sign-in</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && !users.length && !error && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  No invited users yet. Use “Invite user” to add the first one.
                </td>
              </tr>
            )}
            {users.map((u) => {
              const self = u.id === me;
              const isBusy = busy === u.id;
              return (
                <tr key={u.id} className="border-b border-border last:border-0 align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium">{u.name || u.email}</div>
                    {u.name && <div className="text-xs text-muted-foreground">{u.email}</div>}
                    {self && <div className="text-xs text-primary">You</div>}
                  </td>
                  <td className="px-4 py-3">
                    {editing === u.id ? (
                      <div className="space-y-3">
                        <AccessPicker
                          isAdmin={draft.isAdmin}
                          sections={draft.sections}
                          onChange={setDraft}
                        />
                        <div className="flex gap-2">
                          <button
                            className={btn}
                            disabled={isBusy}
                            onClick={() =>
                              run(u.id, async () => {
                                replace((await updateAdminUser(u.id, draft)).user);
                                setEditing(null);
                              })
                            }
                          >
                            Save access
                          </button>
                          <button className={btn} onClick={() => setEditing(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : u.isAdmin ? (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
                        Administrator
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {u.sections.map((s) => (
                          <span key={s} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                            {SECTION_INFO[s].label}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge u={u} />
                    {u.inviteExpiresAt && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        link expires {when(u.inviteExpiresAt)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell text-muted-foreground">
                    {when(u.lastLoginAt)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        className={btn}
                        disabled={isBusy}
                        onClick={() => {
                          setDraft({ isAdmin: u.isAdmin, sections: u.sections });
                          setEditing(u.id);
                        }}
                      >
                        Edit access
                      </button>
                      <button
                        className={btn}
                        disabled={isBusy}
                        onClick={() =>
                          run(u.id, async () => {
                            const res = await resetUserPassword(u.id);
                            replace(res.user);
                            setInvite({ link: res.inviteLink, email: res.user.email });
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          })
                        }
                      >
                        {u.status === 'invited' ? 'New link' : 'Reset password'}
                      </button>
                      {!self && u.status !== 'invited' && (
                        <button
                          className={btn}
                          disabled={isBusy}
                          onClick={() =>
                            run(u.id, async () => {
                              replace(
                                (
                                  await updateAdminUser(u.id, {
                                    status: u.status === 'disabled' ? 'active' : 'disabled',
                                  })
                                ).user
                              );
                            })
                          }
                        >
                          {u.status === 'disabled' ? 'Enable' : 'Disable'}
                        </button>
                      )}
                      {!self && (
                        <button
                          className={`${btn} text-destructive`}
                          disabled={isBusy}
                          onClick={() => {
                            if (
                              !window.confirm(
                                `Delete ${u.email}? They will lose access immediately.`
                              )
                            )
                              return;
                            void run(u.id, async () => {
                              await removeAdminUser(u.id);
                              setUsers((list) => list.filter((x) => x.id !== u.id));
                            });
                          }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
