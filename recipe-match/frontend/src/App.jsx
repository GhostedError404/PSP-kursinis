import { useEffect, useMemo, useState } from 'react';
import { RecipeApi } from './api/RecipeApi.js';
import IngredientPicker from './components/IngredientPicker.jsx';
import ResultList from './components/ResultList.jsx';

export default function App() {
  const api = useMemo(() => new RecipeApi(), []);

  const [ingredients, setIngredients] = useState([]);
  const [selected, setSelected] = useState([]);
  const [results, setResults] = useState(null);
  const [warning, setWarning] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.getIngredients().then(setIngredients).catch((e) => setError(e.message));
  }, [api]);

  const toggle = (name) => {
    setError(null);
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const search = async () => {
    setWarning(null);
    if (selected.length === 0) {
      setResults(null);
      setError('Pasirinkite bent vieną ingredientą.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await api.recommend(selected);
      setResults(data.results);
      setWarning(data.warning);
    } catch (e) {
      setResults(null);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page">
      <header>
        <h1>Recipes Match</h1>
        <p className="lead">Pažymėkite, ką turite namuose, ir pamatysite, ką galite gaminti.</p>
      </header>

      <section aria-labelledby="have-title">
        <h2 id="have-title">Ką turite namuose?</h2>
        <IngredientPicker ingredients={ingredients} selected={selected} onToggle={toggle} />
        <div className="actions">
          <button type="button" className="primary" onClick={search} disabled={loading}>
            {loading ? 'Ieškoma…' : 'Ieškoti receptų'}
          </button>
          <span className="count">Pasirinkta: {selected.length}</span>
        </div>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
      </section>

      {results && (
        <section aria-labelledby="res-title">
          <h2 id="res-title">Tinkami receptai</h2>
          {warning && <p className="notice notice-warn" role="status">{warning}</p>}
          <ResultList results={results} />
        </section>
      )}
    </main>
  );
}
