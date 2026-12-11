import { IngredientSet } from '../models/IngredientSet.js';
import { RecipeMatch } from '../models/RecipeMatch.js';
import { ValidationError } from '../errors/AppError.js';

export class RecipeRecommender {
  static LOW_MATCH_PERCENT = 60;

  #recipes;
  #settings;
  #strategies;

  constructor(recipeRepository, settingsRepository, strategyRegistry) {
    this.#recipes = recipeRepository;
    this.#settings = settingsRepository;
    this.#strategies = strategyRegistry;
  }

  async recommend(householdId, rawIngredients) {
    const available = this.#parseInput(rawIngredients);

    const settings = await this.#settings.findByHousehold(householdId);
    const strategy = this.#strategies.get(settings.scoringStrategy);

    const candidates = await this.#recipes.findCandidatesByIngredients(
      householdId,
      available,
      settings.includePublicRecipes
    );

    const matches = candidates
      .map((recipe) => strategy.score(recipe, available))
      .filter((m) => m.meetsThreshold(settings.minMatchPercent))
      .sort(RecipeMatch.compare);

    return { matches, warning: this.#buildWarning(matches), settings };
  }

  #parseInput(rawIngredients) {
    if (!Array.isArray(rawIngredients)) {
      throw new ValidationError('The ingredient list must be an array.');
    }
    const available = new IngredientSet(rawIngredients);
    if (available.isEmpty()) {
      throw new ValidationError('Select at least one ingredient.');
    }
    return available;
  }

  #buildWarning(matches) {
    const hasLowMatch = matches.some((m) => m.percent < RecipeRecommender.LOW_MATCH_PERCENT);
    return hasLowMatch
      ? 'Some recipes match only a few of your ingredients – you will need to buy extra ingredients for them.'
      : null;
  }
}
