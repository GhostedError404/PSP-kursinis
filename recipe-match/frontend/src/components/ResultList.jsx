import { useCallback, useState } from 'react';
import RecipeDetail from './RecipeDetail.jsx';

const PAGE = 15;

function IngredientStrip({ matched, missing }) {
  const segments = [
    ...matched.map((name) => ({ name, have: true })),
    ...missing.map((name) => ({ name, have: false })),
  ];
  return (
    <ul className="strip" aria-hidden="true">
      {segments.map((s) => (
        <li key={s.name} className={s.have ? 'seg seg-have' : 'seg'} />
      ))}
    </ul>
  );
}

function RecipeCard({ result, loadDetail }) {
  const { id, name, isPublic, category, imageUrl, percent, matchedIngredients, missingIngredients, ignoredIngredients, countedIngredients } = result;
  const [open, setOpen] = useState(false);
  const load = useCallback(() => loadDetail(id, isPublic), [loadDetail, id, isPublic]);

  return (
    <li className="recipe">
      <div className="recipe-row">
        {imageUrl && <img className="thumb" src={`${imageUrl}/small`} alt="" loading="lazy" />}
        <div className="recipe-body">
          <div className="recipe-head">
            <div>
              <h3>{name}</h3>
              <p className="badges">
                <span className={isPublic ? 'badge badge-public' : 'badge badge-own'}>
                  {isPublic ? 'Public catalogue' : 'Our recipe'}
                </span>
                {category && <span className="badge">{category}</span>}
              </p>
            </div>
            <p className="percent">{percent} %</p>
          </div>
          <IngredientStrip matched={matchedIngredients} missing={missingIngredients} />
          <p className="recipe-meta">
            You have {matchedIngredients.length} of {countedIngredients} ingredients
            {missingIngredients.length > 0 && <> · missing: {missingIngredients.join(', ')}</>}
            {ignoredIngredients.length > 0 && <> · not counted: {ignoredIngredients.join(', ')}</>}
          </p>
          <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide instructions' : 'How to make it?'}
          </button>
        </div>
      </div>
      {open && <RecipeDetail load={load} />}
    </li>
  );
}

export default function ResultList({ results, minPercent, loadDetail }) {
  const [shown, setShown] = useState(PAGE);

  if (results.length === 0) {
    return (
      <p className="empty">
        No matching recipes found. Add more ingredients – we show recipes for which you have at least{' '}
        {minPercent} % of the ingredients.
      </p>
    );
  }
  return (
    <>
      <p className="muted small">Recipes found: {results.length}</p>
      <ol className="recipes">
        {results.slice(0, shown).map((r) => (
          <RecipeCard key={r.id} result={r} loadDetail={loadDetail} />
        ))}
      </ol>
      {shown < results.length && (
        <div className="actions">
          <button type="button" className="secondary" onClick={() => setShown(shown + PAGE)}>
            Show more ({results.length - shown})
          </button>
        </div>
      )}
    </>
  );
}
