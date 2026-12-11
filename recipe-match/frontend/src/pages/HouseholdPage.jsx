import { useEffect, useState } from 'react';

const formatDate = (value) =>
  new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export default function HouseholdPage({ api, isOwner, currentUserId }) {
  const [members, setMembers] = useState(null);
  const [invites, setInvites] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(null);

  const reload = async () => {
    try {
      setMembers(await api.getMembers());
      if (isOwner) setInvites(await api.getInvites());
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    reload();
  }, [api]);

  const createInvite = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.createInvite();
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (code) => {
    if (!window.confirm(`Revoke invite ${code}?`)) return;
    setError(null);
    try {
      await api.revokeInvite(code);
      await reload();
    } catch (e) {
      setError(e.message);
    }
  };

  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
    } catch {
      setCopied(null);
    }
  };

  return (
    <>
      <section aria-labelledby="members-title">
        <h2 id="members-title">Members</h2>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {members && (
          <ul className="recipes">
            {members.map((m) => (
              <li key={m.id} className="recipe member">
                <div>
                  <strong>{m.displayName}</strong>
                  {m.id === currentUserId && <span className="muted"> (you)</span>}
                  <div className="muted small">{m.email}</div>
                </div>
                <span className={`role role-${m.role}`}>{m.role}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="invites-title">
        <h2 id="invites-title">Invite someone</h2>
        {!isOwner ? (
          <p className="muted">Only the household owner can invite new members.</p>
        ) : (
          <>
            <p className="muted">
              Share a code with the person you want to add. They choose “Join a household” when creating an account. Each
              code works once and expires after 7 days.
            </p>
            <div className="actions">
              <button type="button" className="primary" onClick={createInvite} disabled={busy}>
                {busy ? 'Creating…' : 'Create invite code'}
              </button>
            </div>
            {invites.length > 0 && (
              <ul className="recipes invites">
                {invites.map((i) => (
                  <li key={i.code} className="recipe member">
                    <div>
                      <code className="invite-code">{i.code}</code>
                      <div className="muted small">Expires {formatDate(i.expiresAt)}</div>
                    </div>
                    <div className="invite-actions">
                      <button type="button" className="link" onClick={() => copy(i.code)}>
                        {copied === i.code ? 'Copied' : 'Copy'}
                      </button>
                      <button type="button" className="link danger" onClick={() => revoke(i.code)}>
                        Revoke
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </>
  );
}
