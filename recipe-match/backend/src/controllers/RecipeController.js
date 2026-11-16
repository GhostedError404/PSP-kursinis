import { ValidationError } from '../errors/ValidationError.js';

export class RecipeController {
  #recommender;
  #repository;

  constructor(recommender, repository) {
    this.#recommender = recommender;
    this.#repository = repository;
  }

  listIngredients = async (_req, res, next) => {
    try {
      res.json({ ingredients: await this.#repository.findAllIngredientNames() });
    } catch (err) {
      next(err);
    }
  };

  recommend = async (req, res, next) => {
    try {
      const { matches, warning } = await this.#recommender.recommend(req.body?.ingredients);
      res.json({ results: matches, warning });
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      next(err);
    }
  };
}
