import { IngredientSet } from './IngredientSet.js';

export class Recipe {
  #id;
  #name;
  #ingredients;

  constructor(id, name, ingredientNames) {
    this.#id = id;
    this.#name = name;
    this.#ingredients = new IngredientSet(ingredientNames);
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
}
