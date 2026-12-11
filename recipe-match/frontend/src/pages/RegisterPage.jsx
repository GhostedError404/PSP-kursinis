import { useState } from 'react';
import { RecipeApi } from '../api/RecipeApi.js';

export default function RegisterPage({ onLogin, onCancel }) {
  const [mode, setMode] = useState('create');
  const [form, setForm] = useState({ email: '', password: '', displayName: '', householdName: '', inviteCode: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { email, password, displayName, householdName, inviteCode } = form;
    try {
      const session =
        mode === 'create'
          ? await RecipeApi.register({ email, password, displayName, householdName })
          : await RecipeApi.join({ email, password, displayName, inviteCode });
      onLogin(session);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page page-narrow">
      <h1>Recipes Match</h1>
      <p className="lead">Create an account.</p>

      <form className="card form" onSubmit={submit}>
        <fieldset>
          <legend>I want to</legend>
          <label className="radio">
            <input type="radio" name="mode" checked={mode === 'create'} onChange={() => setMode('create')} />
            Start a new household (you become its owner)
          </label>
          <label className="radio">
            <input type="radio" name="mode" checked={mode === 'join'} onChange={() => setMode('join')} />
            Join a household with an invite code
          </label>
        </fieldset>

        {mode === 'create' ? (
          <label>
            Household name
            <input value={form.householdName} onChange={set('householdName')} maxLength={100} placeholder="e.g. Novak family" required />
          </label>
        ) : (
          <label>
            Invite code
            <input value={form.inviteCode} onChange={set('inviteCode')} placeholder="XXXX-XXXX-XXXX" autoComplete="off" required />
          </label>
        )}
        <label>
          Your name
          <input value={form.displayName} onChange={set('displayName')} maxLength={100} autoComplete="name" required />
        </label>
        <label>
          Email
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
        </label>
        <label>
          Password <span className="muted">(at least 8 characters)</span>
          <input type="password" value={form.password} onChange={set('password')} minLength={8} autoComplete="new-password" required />
        </label>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Creating account…' : mode === 'create' ? 'Create household' : 'Join household'}
        </button>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
      </form>

      <p className="browse">
        Already have an account?{' '}
        <button type="button" className="link" onClick={onCancel}>
          Log in
        </button>
      </p>
    </main>
  );
}
