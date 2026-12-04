import { useState } from 'react';

const DEMO_ACCOUNTS = {
  admin: {
    username: 'admin',
    password: 'admin123',
    label: 'Administrator',
    description: 'Full access, including areas and deleting passengers.',
  },
  user: {
    username: 'user',
    password: 'user123',
    label: 'User',
    description: 'Register passengers and view journey reports.',
  },
};

const SHIELD_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

const USER_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);

export default function Login({ onLogin, notice = '' }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onLogin(username, password);
    } catch (err) {
      setError(err.message || 'Unable to log in.');
    } finally {
      setBusy(false);
    }
  }

  function useDemo(role) {
    const account = DEMO_ACCOUNTS[role];
    setUsername(account.username);
    setPassword(account.password);
    setError('');
  }

  return (
    <div className="login-screen">
      <div className="login-shell">
        <aside className="login-aside">
          <div className="login-brand">
            <span className="brand-mark">BB</span>
            <div>
              <strong>Bus Booking</strong>
              <small>Passenger management</small>
            </div>
          </div>

          <div className="login-intro">
            <h1>Journeys, organised.</h1>
            <p>Register passengers, plan multi-date trips and keep every fare record in one clean workspace.</p>
          </div>

          <ul className="login-highlights">
            <li>Single, continuous range and alternate-date journeys</li>
            <li>Date-wise reports with one-click Excel export</li>
            <li>Central pickup areas and role-based access</li>
          </ul>

          <p className="login-aside-footer">Secure sign-in · Session valid for 8 hours</p>
        </aside>

        <div className="login-panel">
          <div className="login-panel-head">
            <h2>Sign in</h2>
            <p>Choose an account type to get started.</p>
          </div>

          <div className="role-options" aria-label="Demo accounts">
            {Object.entries(DEMO_ACCOUNTS).map(([role, account]) => (
              <button
                key={role}
                type="button"
                className="role-option"
                onClick={() => useDemo(role)}
                disabled={busy}
              >
                <span className={`role-icon role-${role}`}>
                  {role === 'admin' ? SHIELD_ICON : USER_ICON}
                </span>
                <span>
                  <strong>{account.label}</strong>
                  <small>{account.description}</small>
                </span>
                <span className="role-arrow" aria-hidden="true">→</span>
              </button>
            ))}
          </div>

          {notice && <div className="banner banner-error">{notice}</div>}
          {error && <div className="banner banner-error">{error}</div>}

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="login-username">Username</label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                placeholder="Enter username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary login-submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Log in'}
            </button>
          </form>

          <p className="login-note">
            Demo credentials can be changed with <code>ADMIN_*</code>, <code>USER_*</code> and{' '}
            <code>SESSION_SECRET</code> in <code>.env</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
