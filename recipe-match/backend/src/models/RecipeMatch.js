export class RecipeMatch {
  #recipe;
  #matched;
  #missing;
  #score;

  constructor(recipe, matched, missing, score) {
    this.#recipe = recipe;
    this.#matched = matched;
    this.#missing = missing;
    this.#score = score;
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

  get score() {
    return this.#score;
  }

  get percent() {
    return Math.floor(this.#score * 100);
  }

  toJSON() {
    return {
      id: this.#recipe.id,
      name: this.#recipe.name,
      percent: this.percent,
      matchedIngredients: this.#matched.toArray(),
      missingIngredients: this.#missing.toArray(),
      totalIngredients: this.#recipe.ingredients.size,
    };
  }
}
