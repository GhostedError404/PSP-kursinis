export class RecipeController {
  #recommender;
  #recipes;

  constructor(recommender, recipeService) {
    this.#recommender = recommender;
    this.#recipes = recipeService;
  }

  listIngredients = async (req, res) => {
    res.json({ ingredients: await this.#recipes.listIngredients(req.auth.householdId) });
  };

  listRecipes = async (req, res) => {
    res.json({ recipes: await this.#recipes.list(req.auth.householdId) });
  };

  getRecipe = async (req, res) => {
    res.json({ recipe: await this.#recipes.get(req.auth.householdId, Number(req.params.recipeId)) });
  };

  createRecipe = async (req, res) => {
    const recipe = await this.#recipes.create(req.auth.householdId, req.body);
    res.status(201).json({ recipe });
  };

  deleteRecipe = async (req, res) => {
    await this.#recipes.delete(req.auth.householdId, Number(req.params.recipeId));
    res.status(204).end();
  };

  recommend = async (req, res) => {
    const { matches, warning, settings } = await this.#recommender.recommend(
      req.auth.householdId,
      req.body?.ingredients
    );
    res.json({ results: matches, warning, settings });
  };
}
