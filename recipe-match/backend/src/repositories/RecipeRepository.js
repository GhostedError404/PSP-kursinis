import { Recipe } from '../models/Recipe.js';

export class RecipeRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  async findAllIngredientNames() {
    const rows = await this.#db.query('SELECT name FROM ingredients ORDER BY name');
    return rows.map((r) => r.name);
  }

  async findCandidatesByIngredients(ingredientSet) {
    const names = ingredientSet.toArray();
    if (names.length === 0) return [];

    const rows = await this.#db.query(
      `SELECT r.id AS recipe_id, r.name AS recipe_name, i.name AS ingredient_name
         FROM recipes r
         JOIN recipe_ingredients ri ON ri.recipe_id = r.id
         JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE r.id IN (
              SELECT ri2.recipe_id
                FROM recipe_ingredients ri2
                JOIN ingredients i2 ON i2.id = ri2.ingredient_id
               WHERE i2.name IN (?))`,
      [names]
    );
    return this.#toRecipes(rows);
  }

  #toRecipes(rows) {
    const byId = new Map();
    for (const row of rows) {
      if (!byId.has(row.recipe_id)) {
        byId.set(row.recipe_id, { name: row.recipe_name, ingredients: [] });
      }
      byId.get(row.recipe_id).ingredients.push(row.ingredient_name);
    }
    return [...byId.entries()].map(
      ([id, data]) => new Recipe(id, data.name, data.ingredients)
    );
  }
}
