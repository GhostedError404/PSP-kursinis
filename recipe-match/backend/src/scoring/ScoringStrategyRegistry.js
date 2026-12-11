import { ValidationError } from '../errors/AppError.js';
import { RatioScoringStrategy } from './RatioScoringStrategy.js';
import { IgnoreStaplesScoringStrategy } from './IgnoreStaplesScoringStrategy.js';

export class ScoringStrategyRegistry {
  #strategies = new Map();

  register(strategy) {
    if (this.#strategies.has(strategy.id)) {
      throw new Error(`Strategy "${strategy.id}" is already registered.`);
    }
    this.#strategies.set(strategy.id, strategy);
    return this;
  }

  has(id) {
    return this.#strategies.has(id);
  }

  get(id) {
    const strategy = this.#strategies.get(id);
    if (!strategy) throw new ValidationError(`Unknown scoring strategy: ${id}`);
    return strategy;
  }

  list() {
    return [...this.#strategies.values()].map((s) => ({ id: s.id, label: s.label }));
  }

  static createDefault() {
    return new ScoringStrategyRegistry()
      .register(new RatioScoringStrategy())
      .register(new IgnoreStaplesScoringStrategy());
  }
}
