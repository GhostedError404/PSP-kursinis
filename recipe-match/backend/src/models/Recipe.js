import { IngredientSet } from './IngredientSet.js';

export class Recipe {
  #id;
  #name;
  #ingredients;
  #staples;
  #displayNames;
  #details;

  constructor(id, name, ingredientNames, stapleNames = [], details = {}) {
    this.#id = id;
    this.#name = name;
    this.#ingredients = new IngredientSet(ingredientNames);
    this.#staples = this.#ingredients.intersect(new IngredientSet(stapleNames));
    const byKey = new Map();
    for (const raw of ingredientNames) {
      const key = IngredientSet.normalize(raw);
      if (key && !byKey.has(key)) byKey.set(key, String(raw).trim());
    }
    this.#displayNames = byKey;
    this.#details = {
      isPublic: Boolean(details.isPublic),
      category: details.category ?? null,
      instructions: details.instructions ?? null,
      imageUrl: details.imageUrl ?? null,
      sourceUrl: details.sourceUrl ?? null,
      measures: details.measures ?? {},
    };
  }

  get id() {
    return this.#id;
  }

  get name() {
    return this.#name;
  }

  get ingredients() {
    return this.#ingredients;
  }

  get staples() {
    return this.#staples;
  }

  get isPublic() {
    return this.#details.isPublic;
  }

  get category() {
    return this.#details.category;
  }

  get imageUrl() {
    return this.#details.imageUrl;
  }

  toSummaryJSON() {
    return {
      id: this.#id,
      name: this.#name,
      isPublic: this.#details.isPublic,
      category: this.#details.category,
      imageUrl: this.#details.imageUrl,
      ingredients: [...this.#displayNames.values()],
      staples: this.#staples.toArray().map((key) => this.#displayNames.get(key)),
    };
  }

  toJSON() {
    const staples = new Set(this.#staples.toArray());
    return {
      ...this.toSummaryJSON(),
      instructions: this.#details.instructions,
      sourceUrl: this.#details.sourceUrl,
      ingredientDetails: [...this.#displayNames.entries()].map(([key, name]) => ({
        name,
        measure: this.#details.measures[name] ?? null,
        staple: staples.has(key),
      })),
    };
  }
}
