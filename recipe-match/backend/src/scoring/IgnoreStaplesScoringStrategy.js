import { RecipeMatch } from '../models/RecipeMatch.js';

export class IgnoreStaplesScoringStrategy {
  get id() {
    return 'ignore_staples';
  }

  get label() {
    return 'Ignore pantry staples (salt, oil)';
  }

  score(recipe, available) {
    const counted = recipe.ingredients.difference(recipe.staples);
    if (counted.isEmpty()) {
      return new RecipeMatch(
        recipe,
        recipe.ingredients.intersect(available),
        recipe.ingredients.difference(available)
      );
    }
    return new RecipeMatch(
      recipe,
      counted.intersect(available),
      counted.difference(available),
      recipe.staples
    );
  }
}
