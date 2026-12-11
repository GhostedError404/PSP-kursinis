export class CatalogController {
  #catalog;

  constructor(catalogService) {
    this.#catalog = catalogService;
  }

  search = async (req, res) => {
    res.json(await this.#catalog.search(req.query));
  };

  categories = async (_req, res) => {
    res.json({ categories: await this.#catalog.categories() });
  };

  get = async (req, res) => {
    res.json({ recipe: await this.#catalog.get(Number(req.params.recipeId)) });
  };
}
