import { useState } from 'react';
import { RecipeApi } from '../api/RecipeApi.js';

const DEMO_USERS = [
  { email: 'jonas@petraiciai.test', who: 'Petraitis family · owner' },
  { email: 'ona@petraiciai.test', who: 'Petraitis family · member' },
  { email: 'rasa@kazlauskai.test', who: 'Kazlauskas family · owner' },
  { email: 'tomas@kazlauskai.test', who: 'Kazlauskas family · member' },
];

export default function LoginPage({ onLogin, notice, onBrowseCatalog, onRegister, demoMode }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onLogin(await RecipeApi.login(email, password));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page page-narrow">
      <h1>Recipes Match</h1>
      <p className="lead">Log in to your household's recipes.</p>

      <form className="card form" onSubmit={submit}>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        {(error || notice) && (
          <p className="notice notice-error" role="alert">{error ?? notice}</p>
        )}
      </form>

      <p className="browse">
        New here?{' '}
        <button type="button" className="link" onClick={onRegister}>
          Create an account or join a household
        </button>
      </p>
      <p className="browse">
        Or{' '}
        <button type="button" className="link" onClick={onBrowseCatalog}>
          browse the public recipe catalogue without logging in
        </button>
      </p>

      {demoMode && (
      <section className="demo" aria-labelledby="demo-title">
        <h2 id="demo-title">Demo accounts</h2>
        <p className="muted">Password for all of them: <code>demo123</code></p>
        <ul className="demo-list">
          {DEMO_USERS.map((u) => (
            <li key={u.email}>
              <button type="button" className="link" onClick={() => { setEmail(u.email); setPassword('demo123'); }}>
                {u.email}
              </button>{' '}
              <span className="muted">{u.who}</span>
            </li>
          ))}
        </ul>
      </section>
      )}
    </main>
  );
}
