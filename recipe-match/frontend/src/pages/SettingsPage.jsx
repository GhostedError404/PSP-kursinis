import { useEffect, useState } from 'react';

export default function SettingsPage({ api, isOwner }) {
  const [strategies, setStrategies] = useState([]);
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getSettings()
      .then((data) => {
        setStrategies(data.strategies);
        setForm(data.settings);
      })
      .catch((e) => setError(e.message));
  }, [api]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setForm(await api.updateSettings({ ...form, minMatchPercent: Number(form.minMatchPercent) }));
      setMessage('Settings saved. They apply only to your household.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!form) return error ? <p className="notice notice-error">{error}</p> : null;

  return (
    <section aria-labelledby="settings-title">
      <h2 id="settings-title">Recommendation rule</h2>
      {!isOwner && (
        <p className="muted">
          These are your household's settings. Only the owner can change them – the server rejects such a request from anyone else (403).
        </p>
      )}
      <form className="card form" onSubmit={save}>
        <label>
          Minimum ingredient match, %
          <input
            type="number"
            min={1}
            max={100}
            step={1}
            value={form.minMatchPercent}
            onChange={(e) => setForm({ ...form, minMatchPercent: e.target.value })}
            disabled={!isOwner}
          />
        </label>
        <fieldset disabled={!isOwner}>
          <legend>How to calculate the match</legend>
          {strategies.map((s) => (
            <label key={s.id} className="radio">
              <input
                type="radio"
                name="strategy"
                value={s.id}
                checked={form.scoringStrategy === s.id}
                onChange={() => setForm({ ...form, scoringStrategy: s.id })}
              />
              {s.label}
            </label>
          ))}
        </fieldset>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.includePublicRecipes}
            onChange={(e) => setForm({ ...form, includePublicRecipes: e.target.checked })}
            disabled={!isOwner}
          />
          Include public catalogue recipes in search
        </label>
        {isOwner && (
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        )}
        {message && <p className="notice notice-ok" role="status">{message}</p>}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
