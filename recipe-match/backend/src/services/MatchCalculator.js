import { RecipeMatch } from '../models/RecipeMatch.js';

export class MatchCalculator {
  calculate(recipe, available) {
    const matched = recipe.ingredients.intersect(available);
    const missing = recipe.ingredients.difference(available);
    const total = recipe.ingredients.size;
    const score = total === 0 ? 0 : matched.size / total;
    return new RecipeMatch(recipe, matched, missing, score);
  }
}
