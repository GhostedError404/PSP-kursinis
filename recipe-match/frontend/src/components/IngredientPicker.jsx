import { useMemo, useState } from 'react';

const MAX_SHOWN = 60;

export default function IngredientPicker({ ingredients, selected, onToggle }) {
  const [filter, setFilter] = useState('');

  const visible = useMemo(() => {
    const f = filter.trim().toLocaleLowerCase('en');
    return ingredients.filter((n) => !selected.includes(n) && (!f || n.toLocaleLowerCase('en').includes(f)));
  }, [ingredients, selected, filter]);

  return (
    <div className="picker">
      {selected.length > 0 && (
        <ul className="chips chips-selected" aria-label="Selected ingredients">
          {selected.map((name) => (
            <li key={name}>
              <button type="button" className="chip chip-on" aria-pressed="true" onClick={() => onToggle(name)}>
                {name} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        type="search"
        className="input picker-search"
        placeholder={`Search ${ingredients.length} ingredients…`}
        aria-label="Search for an ingredient"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <ul className="chips" aria-label="Available ingredients">
        {visible.slice(0, MAX_SHOWN).map((name) => (
          <li key={name}>
            <button type="button" className="chip" aria-pressed="false" onClick={() => onToggle(name)}>
              {name}
            </button>
          </li>
        ))}
      </ul>
      {visible.length > MAX_SHOWN && (
        <p className="muted small">
          Showing {MAX_SHOWN} of {visible.length} – refine your search.
        </p>
      )}
    </div>
  );
}
