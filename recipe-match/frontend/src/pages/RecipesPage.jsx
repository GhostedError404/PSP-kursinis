import { useEffect, useState } from 'react';
import RecipeDetail from '../components/RecipeDetail.jsx';

export default function RecipesPage({ api, isOwner }) {
  const [recipes, setRecipes] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [instructions, setInstructions] = useState('');
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);

  const reload = () => api.getRecipes().then(setRecipes).catch((e) => setError(e.message));
  useEffect(() => {
    reload();
  }, [api]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createRecipe(name, ingredients.split(','), instructions);
      setName('');
      setIngredients('');
      setInstructions('');
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (recipe) => {
    if (!window.confirm(`Delete "${recipe.name}"?`)) return;
    setError(null);
    try {
      await api.deleteRecipe(recipe.id);
      await reload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      {isOwner && (
        <section aria-labelledby="new-title">
          <h2 id="new-title">New recipe</h2>
          <form className="card form" onSubmit={create}>
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} required />
            </label>
            <label>
              Ingredients (separate with commas)
              <input value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder="Potatoes, Onion, Sour Cream" required />
            </label>
            <label>
              Description and preparation method <span className="muted">(optional)</span>
              <textarea
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                rows={5}
                maxLength={5000}
                placeholder="Grate the potatoes, mix with the onions…"
              />
            </label>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Add recipe'}
            </button>
          </form>
        </section>
      )}

      <section aria-labelledby="list-title">
        <h2 id="list-title">Our recipes {recipes && <span className="muted">({recipes.length})</span>}</h2>
        <p className="muted">Private – only your household can see them. Public recipes are in the "Catalogue" tab.</p>
        {!isOwner && <p className="muted">Only the household owner can add and delete recipes.</p>}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {recipes && (
          <ul className="recipes">
            {recipes.map((r) => (
              <li key={r.id} className="recipe">
                <div className="recipe-head">
                  <h3>{r.name}</h3>
                  {isOwner && (
                    <button type="button" className="link danger" onClick={() => remove(r)}>
                      Delete
                    </button>
                  )}
                </div>
                <p className="recipe-meta">
                  {r.category && <span className="badge">{r.category}</span>}{' '}
                  {r.ingredients.map((i) => (
                    <span key={i} className={r.staples.includes(i) ? 'tag tag-staple' : 'tag'}>
                      {i}
                    </span>
                  ))}
                </p>
                <button type="button" className="link" aria-expanded={openId === r.id} onClick={() => setOpenId(openId === r.id ? null : r.id)}>
                  {openId === r.id ? 'Hide instructions' : 'Instructions'}
                </button>
                {openId === r.id && <RecipeDetail load={() => Promise.resolve(r)} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
