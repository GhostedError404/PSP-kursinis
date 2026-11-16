
export class RecipeApi {
  #baseUrl;

  constructor(baseUrl = '/api') {
    this.#baseUrl = baseUrl;
  }

  async getIngredients() {
    const data = await this.#request('/ingredients');
    return data.ingredients;
  }

  /** @returns {Promise<{results: object[], warning: string|null}>} */
  async recommend(ingredients) {
    return this.#request('/recommendations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ingredients }),
    });
  }

  async #request(path, options) {
    let response;
    try {
      response = await fetch(this.#baseUrl + path, options);
    } catch {
      throw new Error('Nepavyko prisijungti prie serverio.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error ?? 'Įvyko nenumatyta klaida.');
    }
    return data;
  }
}
