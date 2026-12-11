import { HouseholdSettings } from '../models/HouseholdSettings.js';

export class SettingsRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  async findByHousehold(householdId) {
    const rows = await this.#db.query(
      `SELECT min_match_percent, scoring_strategy, include_public_recipes
         FROM household_settings WHERE household_id = ?`,
      [householdId]
    );
    if (!rows[0]) return HouseholdSettings.defaults(householdId);
    return new HouseholdSettings({
      householdId,
      minMatchPercent: rows[0].min_match_percent,
      scoringStrategy: rows[0].scoring_strategy,
      includePublicRecipes: Boolean(rows[0].include_public_recipes),
    });
  }

  async save(settings) {
    await this.#db.query(
      `INSERT INTO household_settings (household_id, min_match_percent, scoring_strategy, include_public_recipes)
       VALUES (?, ?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE min_match_percent      = new.min_match_percent,
                               scoring_strategy       = new.scoring_strategy,
                               include_public_recipes = new.include_public_recipes`,
      [settings.householdId, settings.minMatchPercent, settings.scoringStrategy, settings.includePublicRecipes]
    );
  }
}
