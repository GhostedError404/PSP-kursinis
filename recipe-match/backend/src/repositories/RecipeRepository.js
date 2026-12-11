import { Recipe } from '../models/Recipe.js';

const visibleTo = (alias, includePublic) =>
  includePublic ? `(${alias}.household_id = ? OR ${alias}.household_id IS NULL)` : `${alias}.household_id = ?`;

const SUMMARY_COLUMNS = `r.id AS recipe_id, r.name AS recipe_name, r.household_id, r.category,
       r.image_url, i.name AS ingredient_name, i.is_staple, ri.measure`;
const FULL_COLUMNS = `${SUMMARY_COLUMNS}, r.instructions, r.source_url`;

export class RecipeRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  async findIngredientNames(householdId, includePublic = false) {
    const rows = await this.#db.query(
      `SELECT DISTINCT i.name
         FROM ingredients i
         JOIN recipe_ingredients ri ON ri.ingredient_id = i.id
         JOIN recipes r ON r.id = ri.recipe_id
        WHERE ${visibleTo('r', includePublic)}
        ORDER BY i.name`,
      [householdId]
    );
    return rows.map((r) => r.name);
  }

  async findCandidatesByIngredients(householdId, ingredientSet, includePublic = false) {
    const names = ingredientSet.toArray();
    if (names.length === 0) return [];

    const rows = await this.#db.query(
      `SELECT ${SUMMARY_COLUMNS}
         FROM (SELECT DISTINCT ri2.recipe_id
                 FROM ingredients i2
                 JOIN recipe_ingredients ri2 ON ri2.ingredient_id = i2.id
                 JOIN recipes r2 ON r2.id = ri2.recipe_id
                WHERE i2.name IN (?) AND ${visibleTo('r2', includePublic)}) c
         JOIN recipes r ON r.id = c.recipe_id
         JOIN recipe_ingredients ri ON ri.recipe_id = r.id
         JOIN ingredients i ON i.id = ri.ingredient_id`,
      [names, householdId]
    );
    return this.#toRecipes(rows);
  }

  async findAllByHousehold(householdId) {
    const rows = await this.#db.query(
      `SELECT ${FULL_COLUMNS}
         FROM recipes r
         JOIN recipe_ingredients ri ON ri.recipe_id = r.id
         JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE r.household_id = ?
        ORDER BY r.name, i.name`,
      [householdId]
    );
    return this.#toRecipes(rows);
  }

  async findById(householdId, recipeId) {
    const rows = await this.#db.query(
      `SELECT ${FULL_COLUMNS}
         FROM recipes r
         JOIN recipe_ingredients ri ON ri.recipe_id = r.id
         JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE r.id = ? AND r.household_id = ?`,
      [recipeId, householdId]
    );
    return this.#toRecipes(rows)[0] ?? null;
  }

  async findPublicById(recipeId) {
    const rows = await this.#db.query(
      `SELECT ${FULL_COLUMNS}
         FROM recipes r
         JOIN recipe_ingredients ri ON ri.recipe_id = r.id
         JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE r.id = ? AND r.household_id IS NULL`,
      [recipeId]
    );
    return this.#toRecipes(rows)[0] ?? null;
  }

  async searchPublic({ query = null, category = null, limit = 24, offset = 0 }) {
    const where = ['r.household_id IS NULL'];
    const params = [];
    if (query) {
      where.push('r.name LIKE ?');
      params.push(`%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    }
    if (category) {
      where.push('r.category = ?');
      params.push(category);
    }
    const condition = where.join(' AND ');
    const [{ total }] = await this.#db.query(`SELECT COUNT(*) AS total FROM recipes r WHERE ${condition}`, params);
    const page = await this.#db.query(
      `SELECT r.id FROM recipes r WHERE ${condition} ORDER BY r.name LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    if (page.length === 0) return { total, recipes: [] };

    const rows = await this.#db.query(
      `SELECT ${SUMMARY_COLUMNS}
         FROM recipes r
         JOIN recipe_ingredients ri ON ri.recipe_id = r.id
         JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE r.id IN (?)
        ORDER BY r.name`,
      [page.map((p) => p.id)]
    );
    return { total, recipes: this.#toRecipes(rows) };
  }

  async findPublicCategories() {
    const rows = await this.#db.query(
      `SELECT category, COUNT(*) AS count FROM recipes
        WHERE household_id IS NULL AND category IS NOT NULL
        GROUP BY category ORDER BY category`
    );
    return rows.map((r) => ({ name: r.category, count: r.count }));
  }

  async create(householdId, { name, ingredients, instructions = null }) {
    const recipeId = await this.#db.transaction(async (tx) => {
      const result = await tx.query(
        'INSERT INTO recipes (household_id, name, instructions) VALUES (?, ?, ?)',
        [householdId, name, instructions]
      );
      await tx.query('INSERT IGNORE INTO ingredients (name) VALUES ?', [ingredients.map((n) => [n])]);
      await tx.query(
        `INSERT IGNORE INTO recipe_ingredients (recipe_id, ingredient_id)
         SELECT ?, id FROM ingredients WHERE name IN (?)`,
        [result.insertId, ingredients]
      );
      return result.insertId;
    });
    return this.findById(householdId, recipeId);
  }

  async delete(householdId, recipeId) {
    const result = await this.#db.query('DELETE FROM recipes WHERE id = ? AND household_id = ?', [
      recipeId,
      householdId,
    ]);
    return result.affectedRows > 0;
  }

  #toRecipes(rows) {
    const byId = new Map();
    for (const row of rows) {
      if (!byId.has(row.recipe_id)) {
        byId.set(row.recipe_id, {
          name: row.recipe_name,
          ingredients: [],
          staples: [],
          measures: {},
          isPublic: row.household_id === null,
          category: row.category,
          imageUrl: row.image_url,
          instructions: row.instructions ?? null,
          sourceUrl: row.source_url ?? null,
        });
      }
      const recipe = byId.get(row.recipe_id);
      recipe.ingredients.push(row.ingredient_name);
      if (row.is_staple) recipe.staples.push(row.ingredient_name);
      if (row.measure) recipe.measures[row.ingredient_name] = row.measure;
    }
    return [...byId.entries()].map(
      ([id, d]) => new Recipe(id, d.name, d.ingredients, d.staples, d)
    );
  }
}
