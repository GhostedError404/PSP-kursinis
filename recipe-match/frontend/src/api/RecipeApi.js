export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export class RecipeApi {
  #baseUrl;
  #session;
  #onUnauthorized;

  constructor({ session, onUnauthorized, baseUrl = '/api' }) {
    this.#baseUrl = baseUrl;
    this.#session = session;
    this.#onUnauthorized = onUnauthorized;
  }

  static async getConfig(baseUrl = '/api') {
    return RecipeApi.#send(`${baseUrl}/config`, {});
  }

  static async register(details, baseUrl = '/api') {
    return RecipeApi.#send(`${baseUrl}/auth/register`, { method: 'POST', body: JSON.stringify(details) });
  }

  static async join(details, baseUrl = '/api') {
    return RecipeApi.#send(`${baseUrl}/auth/join`, { method: 'POST', body: JSON.stringify(details) });
  }

  static async login(email, password, baseUrl = '/api') {
    return RecipeApi.#send(`${baseUrl}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  static async searchCatalog({ q = '', category = '', page = 1 } = {}, baseUrl = '/api') {
    const params = new URLSearchParams({ q, category, page: String(page) });
    return RecipeApi.#send(`${baseUrl}/catalog?${params}`, {});
  }

  static async catalogCategories(baseUrl = '/api') {
    return (await RecipeApi.#send(`${baseUrl}/catalog/categories`, {})).categories;
  }

  static async getCatalogRecipe(id, baseUrl = '/api') {
    return (await RecipeApi.#send(`${baseUrl}/catalog/${id}`, {})).recipe;
  }

  async getRecipeDetail(id, isPublic) {
    if (isPublic) return RecipeApi.getCatalogRecipe(id, this.#baseUrl);
    return (await this.#request(`${this.#household}/recipes/${id}`)).recipe;
  }

  get #household() {
    return `/households/${this.#session.user.household.id}`;
  }

  async getIngredients() {
    return (await this.#request(`${this.#household}/ingredients`)).ingredients;
  }

  async recommend(ingredients) {
    return this.#request(`${this.#household}/recommendations`, {
      method: 'POST',
      body: JSON.stringify({ ingredients }),
    });
  }

  async getRecipes() {
    return (await this.#request(`${this.#household}/recipes`)).recipes;
  }

  async createRecipe(name, ingredients, instructions) {
    return (
      await this.#request(`${this.#household}/recipes`, {
        method: 'POST',
        body: JSON.stringify({ name, ingredients, instructions }),
      })
    ).recipe;
  }

  async deleteRecipe(id) {
    await this.#request(`${this.#household}/recipes/${id}`, { method: 'DELETE' });
  }

  async getMembers() {
    return (await this.#request(`${this.#household}/members`)).members;
  }

  async getInvites() {
    return (await this.#request(`${this.#household}/invites`)).invites;
  }

  async createInvite() {
    return (await this.#request(`${this.#household}/invites`, { method: 'POST' })).invite;
  }

  async revokeInvite(code) {
    await this.#request(`${this.#household}/invites/${encodeURIComponent(code)}`, { method: 'DELETE' });
  }

  async getSettings() {
    return this.#request(`${this.#household}/settings`);
  }

  async updateSettings(settings) {
    return (
      await this.#request(`${this.#household}/settings`, {
        method: 'PUT',
        body: JSON.stringify(settings),
      })
    ).settings;
  }

  async #request(path, options = {}) {
    try {
      return await RecipeApi.#send(this.#baseUrl + path, {
        ...options,
        headers: { Authorization: `Bearer ${this.#session.token}` },
      });
    } catch (err) {
      if (err.status === 401) this.#onUnauthorized?.();
      throw err;
    }
  }

  static async #send(url, options) {
    let response;
    try {
      response = await fetch(url, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...options.headers },
      });
    } catch {
      throw new ApiError('Could not reach the server.', 0);
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(data.error ?? 'An unexpected error occurred.', response.status);
    }
    return data;
  }
}
