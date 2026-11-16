export class IngredientSet {
  #names;

  constructor(names = []) {
    this.#names = new Set(
      names.map((n) => IngredientSet.normalize(n)).filter((n) => n.length > 0)
    );
  }

  static normalize(name) {
    return String(name ?? '').trim().toLocaleLowerCase('lt');
  }

  get size() {
    return this.#names.size;
  }

  isEmpty() {
    return this.#names.size === 0;
  }

  has(name) {
    return this.#names.has(IngredientSet.normalize(name));
  }

  toArray() {
    return [...this.#names];
  }

  intersect(other) {
    return new IngredientSet(this.toArray().filter((n) => other.has(n)));
  }

  difference(other) {
    return new IngredientSet(this.toArray().filter((n) => !other.has(n)));
  }
}
