import { useState } from 'react';

const INPUT_CLASS =
  'w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:bg-slate-100 disabled:text-muted';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-700';

const EMPTY_FORM = { username: '', password: '', role: 'user' };

export default function UsersConfig({
  users = [],
  loading = false,
  error = '',
  currentUsername = '',
  onAdd,
  onDelete,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const username = form.username.trim();

    if (!username) {
      setFormError('Enter a username.');
      return;
    }
    if (form.password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const failure = await onAdd({ username, password: form.password, role: form.role });
      if (failure) setFormError(failure);
      else setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-2xl rounded-xl border border-line bg-surface p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">Users</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Add login accounts for the team. Admins can edit, delete and configure.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary-dark">
          {users.length}
        </span>
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-danger-soft px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      <form
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_auto] sm:items-end"
        onSubmit={handleSubmit}
      >
        <div className="min-w-0">
          <label htmlFor="new-user-username" className={LABEL_CLASS}>Username</label>
          <input
            id="new-user-username"
            type="text"
            autoComplete="off"
            maxLength={40}
            className={`${INPUT_CLASS} mt-1.5`}
            value={form.username}
            onChange={(event) => update('username', event.target.value)}
            disabled={saving}
          />
        </div>

        <div className="min-w-0">
          <label htmlFor="new-user-password" className={LABEL_CLASS}>Password</label>
          <input
            id="new-user-password"
            type="password"
            autoComplete="new-password"
            maxLength={100}
            className={`${INPUT_CLASS} mt-1.5`}
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
            disabled={saving}
          />
        </div>

        <div className="min-w-0">
          <label htmlFor="new-user-role" className={LABEL_CLASS}>Role</label>
          <select
            id="new-user-role"
            className={`${INPUT_CLASS} mt-1.5`}
            value={form.role}
            onChange={(event) => update('role', event.target.value)}
            disabled={saving}
          >
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </div>

        <button
          type="submit"
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
          disabled={saving}
        >
          {saving ? 'Adding…' : 'Add user'}
        </button>
      </form>

      {formError && (
        <span className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-danger" role="alert">
          <span className="grid size-3.5 place-items-center rounded-full bg-danger text-[9px] font-bold text-white">!</span>
          {formError}
        </span>
      )}

      {loading ? (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">Loading users…</p>
      ) : users.length === 0 ? (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">
          No accounts yet. Add one above.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-lg border border-line">
          {users.map((user) => {
            const isSelf =
              String(user.username).toLowerCase() === String(currentUsername).toLowerCase();
            const isAdminUser = user.role === 'admin';

            return (
              <li key={user.id} className="flex items-center gap-3 px-3 py-2.5">
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    isAdminUser ? 'bg-primary-soft text-primary-dark' : 'bg-slate-100 text-slate-600'
                  }`}
                  aria-hidden="true"
                >
                  {String(user.username).slice(0, 1).toUpperCase()}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <strong className="truncate text-sm text-ink">{user.username}</strong>
                    {isSelf && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        You
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-muted">
                    {user.createdAt
                      ? `Added ${new Date(user.createdAt).toLocaleDateString('en-GB')}`
                      : '—'}
                  </span>
                </div>

                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    isAdminUser
                      ? 'bg-primary-soft text-primary-dark'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {isAdminUser ? 'Admin' : 'User'}
                </span>

                <button
                  type="button"
                  className="shrink-0 rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-danger transition hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => onDelete(user)}
                  disabled={isSelf}
                  title={isSelf ? 'You cannot delete your own account' : `Delete ${user.username}`}
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] leading-relaxed text-muted">
        New accounts can sign in immediately. Existing sessions stay active until logout.
      </p>
    </section>
  );
}
