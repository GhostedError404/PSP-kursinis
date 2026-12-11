import { useCallback, useEffect, useMemo, useState } from 'react';
import { RecipeApi } from './api/RecipeApi.js';
import { clearSession, loadSession, saveSession } from './session.js';
import LoginPage from './pages/LoginPage.jsx';
import SearchPage from './pages/SearchPage.jsx';
import RecipesPage from './pages/RecipesPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import HouseholdPage from './pages/HouseholdPage.jsx';

const TABS = [
  { id: 'search', label: 'Search' },
  { id: 'recipes', label: 'Our recipes' },
  { id: 'catalog', label: 'Catalogue' },
  { id: 'household', label: 'Household' },
  { id: 'settings', label: 'Settings' },
];

const ROLE_LABEL = { owner: 'owner', member: 'member' };

export default function App() {
  const [session, setSession] = useState(loadSession);
  const [tab, setTab] = useState('search');
  const [notice, setNotice] = useState(null);
  const [browsingCatalog, setBrowsingCatalog] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    RecipeApi.getConfig()
      .then((config) => setDemoMode(Boolean(config.demoMode)))
      .catch(() => setDemoMode(false));
  }, []);

  const logout = useCallback((message = null) => {
    clearSession();
    setSession(null);
    setNotice(message);
    setTab('search');
  }, []);

  const api = useMemo(
    () =>
      session
        ? new RecipeApi({ session, onUnauthorized: () => logout('Your session has expired – please log in again.') })
        : null,
    [session, logout]
  );

  const onLogin = (newSession) => {
    saveSession(newSession);
    setSession(newSession);
    setNotice(null);
    setRegistering(false);
  };

  if (!session && browsingCatalog) {
    return (
      <main className="page">
        <header className="topbar">
          <h1>Recipes Match</h1>
          <button type="button" className="link" onClick={() => setBrowsingCatalog(false)}>
            Log in
          </button>
        </header>
        <CatalogPage />
      </main>
    );
  }

  if (!session && registering) {
    return <RegisterPage onLogin={onLogin} onCancel={() => setRegistering(false)} />;
  }

  if (!session) {
    return (
      <LoginPage
        onLogin={onLogin}
        notice={notice}
        demoMode={demoMode}
        onBrowseCatalog={() => setBrowsingCatalog(true)}
        onRegister={() => setRegistering(true)}
      />
    );
  }

  const { user } = session;
  const isOwner = user.role === 'owner';

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <h1>Recipes Match</h1>
          <p className="lead">
            {user.household.name} · {user.displayName}{' '}
            <span className={`role role-${user.role}`}>{ROLE_LABEL[user.role]}</span>
          </p>
        </div>
        <button type="button" className="link" onClick={() => logout()}>
          Log out
        </button>
      </header>

      <nav className="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? 'tab tab-on' : 'tab'}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'search' && <SearchPage key={user.id} api={api} />}
      {tab === 'recipes' && <RecipesPage key={user.id} api={api} isOwner={isOwner} />}
      {tab === 'catalog' && <CatalogPage />}
      {tab === 'household' && <HouseholdPage key={user.id} api={api} isOwner={isOwner} currentUserId={user.id} />}
      {tab === 'settings' && <SettingsPage key={user.id} api={api} isOwner={isOwner} />}
    </main>
  );
}
