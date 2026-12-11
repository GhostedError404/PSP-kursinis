import { useEffect, useState } from 'react';

export default function RecipeDetail({ load }) {
  const [recipe, setRecipe] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    load().then(setRecipe).catch((e) => setError(e.message));
  }, [load]);

  if (error) return <p className="notice notice-error">{error}</p>;
  if (!recipe) return <p className="muted small">Loading…</p>;

  return (
    <div className="detail">
      <h4>Ingredients</h4>
      <ul className="detail-ingredients">
        {recipe.ingredientDetails.map((i) => (
          <li key={i.name}>
            <strong>{i.name}</strong>
            {i.measure && <span className="muted"> – {i.measure}</span>}
          </li>
        ))}
      </ul>
      <h4>Instructions</h4>
      {recipe.instructions ? (
        <p className="instructions">{recipe.instructions}</p>
      ) : (
        <p className="muted">No instructions provided.</p>
      )}
      {recipe.isPublic && (
        <p className="muted small">
          Source:{' '}
          <a href={recipe.sourceUrl} target="_blank" rel="noreferrer noopener">
            {new URL(recipe.sourceUrl).hostname}
          </a>{' '}
          · catalogue by TheMealDB
        </p>
      )}
    </div>
  );
}
