import { IngredientSet } from '../models/IngredientSet.js';
import { NotFoundError, ValidationError } from '../errors/AppError.js';

export class RecipeService {
  static MAX_INGREDIENTS = 30;
  static MAX_INSTRUCTIONS = 5000;

  #repository;
  #settings;

  constructor(recipeRepository, settingsRepository) {
    this.#repository = recipeRepository;
    this.#settings = settingsRepository;
  }

  async list(householdId) {
    return this.#repository.findAllByHousehold(householdId);
  }

  async listIngredients(householdId) {
    const settings = await this.#settings.findByHousehold(householdId);
    return this.#repository.findIngredientNames(householdId, settings.includePublicRecipes);
  }

  async get(householdId, recipeId) {
    const recipe = await this.#repository.findById(householdId, recipeId);
    if (!recipe) throw new NotFoundError('Recipe not found.');
    return recipe;
  }

  async create(householdId, input) {
    const name = String(input?.name ?? '').trim();
    if (name.length === 0 || name.length > 150) {
      throw new ValidationError('A recipe name is required (up to 150 characters).');
    }
    if (!Array.isArray(input?.ingredients)) {
      throw new ValidationError('The ingredient list must be an array.');
    }
    const seen = new Set();
    const ingredients = [];
    for (const raw of input.ingredients) {
      const display = String(raw ?? '').trim();
      const key = IngredientSet.normalize(display);
      if (key.length === 0 || seen.has(key)) continue;
      if (display.length > 100) throw new ValidationError('Ingredient name is too long.');
      seen.add(key);
      ingredients.push(display);
    }
    if (ingredients.length === 0) {
      throw new ValidationError('A recipe must have at least one ingredient.');
    }
    if (ingredients.length > RecipeService.MAX_INGREDIENTS) {
      throw new ValidationError(`A recipe can have at most ${RecipeService.MAX_INGREDIENTS} ingredients.`);
    }
    const instructions = String(input?.instructions ?? '').trim();
    if (instructions.length > RecipeService.MAX_INSTRUCTIONS) {
      throw new ValidationError(`Instructions can be at most ${RecipeService.MAX_INSTRUCTIONS} characters long.`);
    }
    return this.#repository.create(householdId, { name, ingredients, instructions: instructions || null });
  }

  async delete(householdId, recipeId) {
    const deleted = await this.#repository.delete(householdId, recipeId);
    if (!deleted) throw new NotFoundError('Recipe not found.');
  }
}
