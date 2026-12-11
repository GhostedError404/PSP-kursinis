import { RecipeMatch } from '../models/RecipeMatch.js';

export class RatioScoringStrategy {
  get id() {
    return 'ratio';
  }

  get label() {
    return 'All recipe ingredients';
  }

  score(recipe, available) {
    return new RecipeMatch(
      recipe,
      recipe.ingredients.intersect(available),
      recipe.ingredients.difference(available)
    );
  }
}
