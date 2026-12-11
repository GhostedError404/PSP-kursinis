import { useCallback, useEffect, useState } from 'react';
import { RecipeApi } from '../api/RecipeApi.js';
import RecipeDetail from '../components/RecipeDetail.jsx';

export default function CatalogPage() {
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    RecipeApi.catalogCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      RecipeApi.searchCatalog({ q, category, page })
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [q, category, page]);

  const loadDetail = useCallback(() => RecipeApi.getCatalogRecipe(openId), [openId]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section aria-labelledby="catalog-title">
      <h2 id="catalog-title">Public recipe catalogue</h2>
      <p className="muted">
        Recipes with instructions provided by the app (source: TheMealDB). Every household can see them, and they are
        included in search if enabled in the settings.
      </p>
      <div className="filters">
        <input
          type="search"
          className="input"
          placeholder="Search by name (e.g. chicken)"
          aria-label="Search by name"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
        />
        <select className="input" aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.name} value={c.name}>{c.name} ({c.count})</option>
          ))}
        </select>
      </div>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {data && (
        <>
          <p className="muted small">Found: {data.total}</p>
          <ul className="recipes">
            {data.recipes.map((r) => (
              <li key={r.id} className="recipe">
                <div className="recipe-row">
                  {r.imageUrl && <img className="thumb" src={`${r.imageUrl}/small`} alt="" loading="lazy" />}
                  <div className="recipe-body">
                    <h3>{r.name}</h3>
                    <p className="badges">{r.category && <span className="badge">{r.category}</span>}</p>
                    <p className="recipe-meta">{r.ingredients.join(', ')}</p>
                    <button type="button" className="link" aria-expanded={openId === r.id} onClick={() => setOpenId(openId === r.id ? null : r.id)}>
                      {openId === r.id ? 'Hide instructions' : 'How to make it?'}
                    </button>
                  </div>
                </div>
                {openId === r.id && <RecipeDetail load={loadDetail} />}
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="actions pager">
              <button type="button" className="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Previous</button>
              <span className="count">{page} / {pages}</span>
              <button type="button" className="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next →</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
