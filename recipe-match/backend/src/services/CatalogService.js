import { NotFoundError } from '../errors/AppError.js';

export class CatalogService {
  static PAGE_SIZE = 24;

  #repository;

  constructor(recipeRepository) {
    this.#repository = recipeRepository;
  }

  async search({ q, category, page }) {
    const pageNumber = Math.max(1, Number.parseInt(page, 10) || 1);
    const query = typeof q === 'string' && q.trim() ? q.trim().slice(0, 100) : null;
    const cat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 60) : null;
    const { total, recipes } = await this.#repository.searchPublic({
      query,
      category: cat,
      limit: CatalogService.PAGE_SIZE,
      offset: (pageNumber - 1) * CatalogService.PAGE_SIZE,
    });
    return {
      total,
      page: pageNumber,
      pageSize: CatalogService.PAGE_SIZE,
      recipes: recipes.map((r) => r.toSummaryJSON()),
    };
  }

  async categories() {
    return this.#repository.findPublicCategories();
  }

  async get(recipeId) {
    const recipe = await this.#repository.findPublicById(recipeId);
    if (!recipe) throw new NotFoundError('Recipe not found in the public catalogue.');
    return recipe;
  }
}
