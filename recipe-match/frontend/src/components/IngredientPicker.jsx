
export default function IngredientPicker({ ingredients, selected, onToggle }) {
  return (
    <ul className="chips" aria-label="Turimi ingredientai">
      {ingredients.map((name) => {
        const isOn = selected.includes(name);
        return (
          <li key={name}>
            <button
              type="button"
              className={isOn ? 'chip chip-on' : 'chip'}
              aria-pressed={isOn}
              onClick={() => onToggle(name)}
            >
              {name}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
