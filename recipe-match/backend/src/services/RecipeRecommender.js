import { IngredientSet } from '../models/IngredientSet.js';
import { ValidationError } from '../errors/ValidationError.js';

export class RecipeRecommender {
  static MIN_SCORE = 0.5;
  static LOW_MATCH_SCORE = 0.6;

  #repository;
  #calculator;

  constructor(repository, calculator) {
    this.#repository = repository;
    this.#calculator = calculator;
  }

  /**
   * @param {string[]} rawIngredients naudotojo pasirinkti ingredientai
   * @returns {Promise<{matches: RecipeMatch[], warning: string|null}>}
   */
  async recommend(rawIngredients) {
    const available = this.#parseInput(rawIngredients);

    const candidates = await this.#repository.findCandidatesByIngredients(available);

    const matches = candidates
      .map((recipe) => this.#calculator.calculate(recipe, available))
      .filter((m) => m.score >= RecipeRecommender.MIN_SCORE)
      .sort(RecipeRecommender.#compare);

    return { matches, warning: this.#buildWarning(matches) };
  }

  #parseInput(rawIngredients) {
    if (!Array.isArray(rawIngredients)) {
      throw new ValidationError('Ingredientų sąrašas turi būti masyvas.');
    }
    const available = new IngredientSet(rawIngredients);
    if (available.isEmpty()) {
      throw new ValidationError('Pasirinkite bent vieną ingredientą.');
    }
    return available;
  }

  #buildWarning(matches) {
    const hasLowMatch = matches.some((m) => m.score < RecipeRecommender.LOW_MATCH_SCORE);
    return hasLowMatch
      ? 'Dalis receptų turi mažą sutapimų kiekį, jiems teks pirkti papildomų ingredientų.'
      : null;
  }

  static #compare(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if (a.missing.size !== b.missing.size) return a.missing.size - b.missing.size;
    return a.recipe.name.localeCompare(b.recipe.name, 'lt');
  }
}
