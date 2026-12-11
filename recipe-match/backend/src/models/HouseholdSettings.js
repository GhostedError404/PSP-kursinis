export class HouseholdSettings {
  static DEFAULT_MIN_MATCH_PERCENT = 50;
  static DEFAULT_SCORING_STRATEGY = 'ratio';
  static DEFAULT_INCLUDE_PUBLIC_RECIPES = true;

  constructor({
    householdId,
    minMatchPercent = HouseholdSettings.DEFAULT_MIN_MATCH_PERCENT,
    scoringStrategy = HouseholdSettings.DEFAULT_SCORING_STRATEGY,
    includePublicRecipes = HouseholdSettings.DEFAULT_INCLUDE_PUBLIC_RECIPES,
  }) {
    this.householdId = householdId;
    this.minMatchPercent = minMatchPercent;
    this.scoringStrategy = scoringStrategy;
    this.includePublicRecipes = includePublicRecipes;
    Object.freeze(this);
  }

  static defaults(householdId) {
    return new HouseholdSettings({ householdId });
  }

  toJSON() {
    return {
      minMatchPercent: this.minMatchPercent,
      scoringStrategy: this.scoringStrategy,
      includePublicRecipes: this.includePublicRecipes,
    };
  }
}
