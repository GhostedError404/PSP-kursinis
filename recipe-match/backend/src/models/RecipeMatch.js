import { IngredientSet } from './IngredientSet.js';

export class RecipeMatch {
  #recipe;
  #matched;
  #missing;
  #ignored;

  constructor(recipe, matched, missing, ignored = new IngredientSet()) {
    this.#recipe = recipe;
    this.#matched = matched;
    this.#missing = missing;
    this.#ignored = ignored;
  }

  get recipe() {
    return this.#recipe;
  }

  get matched() {
    return this.#matched;
  }

  get missing() {
    return this.#missing;
  }

  get ignored() {
    return this.#ignored;
  }

  get counted() {
    return this.#matched.size + this.#missing.size;
  }

  get score() {
    return this.counted === 0 ? 0 : this.#matched.size / this.counted;
  }

  get percent() {
    return this.counted === 0 ? 0 : Math.floor((this.#matched.size * 100) / this.counted);
  }

  meetsThreshold(minPercent) {
    return this.counted > 0 && this.#matched.size * 100 >= minPercent * this.counted;
  }

  static compare(a, b) {
    const byScore = b.matched.size * a.counted - a.matched.size * b.counted;
    if (byScore !== 0) return byScore;
    if (a.missing.size !== b.missing.size) return a.missing.size - b.missing.size;
    return a.recipe.name.localeCompare(b.recipe.name, 'en');
  }

  toJSON() {
    return {
      id: this.#recipe.id,
      name: this.#recipe.name,
      isPublic: this.#recipe.isPublic,
      category: this.#recipe.category,
      imageUrl: this.#recipe.imageUrl,
      percent: this.percent,
      matchedIngredients: this.#matched.toArray(),
      missingIngredients: this.#missing.toArray(),
      ignoredIngredients: this.#ignored.toArray(),
      totalIngredients: this.#recipe.ingredients.size,
      countedIngredients: this.counted,
    };
  }
}
