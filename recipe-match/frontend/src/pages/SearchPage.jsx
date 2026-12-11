import { useCallback, useEffect, useState } from 'react';
import IngredientPicker from '../components/IngredientPicker.jsx';
import ResultList from '../components/ResultList.jsx';

const STRATEGY_LABEL = { ratio: 'all ingredients', ignore_staples: 'without pantry staples' };

export default function SearchPage({ api }) {
  const [ingredients, setIngredients] = useState([]);
  const [selected, setSelected] = useState([]);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.getIngredients().then(setIngredients).catch((e) => setError(e.message));
  }, [api]);

  const loadDetail = useCallback((id, isPublic) => api.getRecipeDetail(id, isPublic), [api]);

  const toggle = (name) => {
    setError(null);
    setSelected((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  };

  const search = async () => {
    if (selected.length === 0) {
      setResponse(null);
      setError('Select at least one ingredient.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      setResponse(await api.recommend(selected));
    } catch (e) {
      setResponse(null);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <section aria-labelledby="have-title">
        <h2 id="have-title">What do you have at home?</h2>
        <IngredientPicker ingredients={ingredients} selected={selected} onToggle={toggle} />
        <div className="actions">
          <button type="button" className="primary" onClick={search} disabled={loading}>
            {loading ? 'Searching…' : 'Find recipes'}
          </button>
          <span className="count">Selected: {selected.length}</span>
          {selected.length > 0 && (
            <button type="button" className="link" onClick={() => { setSelected([]); setResponse(null); }}>
              Clear
            </button>
          )}
        </div>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
      </section>

      {response && (
        <section aria-labelledby="res-title">
          <h2 id="res-title">Matching recipes</h2>
          <p className="muted policy">
            Household rule: shown from {response.settings.minMatchPercent} %, scored on{' '}
            {STRATEGY_LABEL[response.settings.scoringStrategy] ?? response.settings.scoringStrategy}, public catalogue{' '}
            {response.settings.includePublicRecipes ? 'included' : 'not included'}
          </p>
          {response.warning && <p className="notice notice-warn" role="status">{response.warning}</p>}
          <ResultList
            key={JSON.stringify(selected)}
            results={response.results}
            minPercent={response.settings.minMatchPercent}
            loadDetail={loadDetail}
          />
        </section>
      )}
    </>
  );
}
