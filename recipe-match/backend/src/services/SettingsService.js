import { HouseholdSettings } from '../models/HouseholdSettings.js';
import { ValidationError } from '../errors/AppError.js';

export class SettingsService {
  #repository;
  #strategies;

  constructor(settingsRepository, strategyRegistry) {
    this.#repository = settingsRepository;
    this.#strategies = strategyRegistry;
  }

  async get(householdId) {
    return this.#repository.findByHousehold(householdId);
  }

  availableStrategies() {
    return this.#strategies.list();
  }

  async update(householdId, input) {
    const current = await this.#repository.findByHousehold(householdId);
    const minMatchPercent = input?.minMatchPercent ?? current.minMatchPercent;
    const scoringStrategy = input?.scoringStrategy ?? current.scoringStrategy;
    const includePublicRecipes = input?.includePublicRecipes ?? current.includePublicRecipes;

    if (!Number.isInteger(minMatchPercent) || minMatchPercent < 1 || minMatchPercent > 100) {
      throw new ValidationError('The minimum match must be a whole number from 1 to 100.');
    }
    if (!this.#strategies.has(scoringStrategy)) {
      throw new ValidationError(`Unknown scoring strategy: ${scoringStrategy}`);
    }

    if (typeof includePublicRecipes !== 'boolean') {
      throw new ValidationError('includePublicRecipes must be true or false.');
    }

    const updated = new HouseholdSettings({ householdId, minMatchPercent, scoringStrategy, includePublicRecipes });
    await this.#repository.save(updated);
    return updated;
  }
}
