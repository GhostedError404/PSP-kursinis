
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

function RecipeCard({ result }) {
  const { name, percent, matchedIngredients, missingIngredients, totalIngredients } = result;
  return (
    <li className="recipe">
      <div className="recipe-head">
        <h3>{name}</h3>
        <p className="percent">{percent} %</p>
      </div>
      <IngredientStrip matched={matchedIngredients} missing={missingIngredients} />
      <p className="recipe-meta">
        Turite {matchedIngredients.length} iš {totalIngredients} ingredientų
        {missingIngredients.length > 0 && <> · trūksta: {missingIngredients.join(', ')}</>}
      </p>
    </li>
  );
}

export default function ResultList({ results }) {
  if (results.length === 0) {
    return (
      <p className="empty">
        Tinkamų receptų nerasta. Pridėkite daugiau ingredientų – rodome receptus,
        kuriems turite bent pusę produktų.
      </p>
    );
  }
  return (
    <ol className="recipes">
      {results.map((r) => (
        <RecipeCard key={r.id} result={r} />
      ))}
    </ol>
  );
}
