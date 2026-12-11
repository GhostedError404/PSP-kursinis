import test from 'node:test';
import assert from 'node:assert/strict';
import { Recipe } from '../src/models/Recipe.js';
import { RecipeMatch } from '../src/models/RecipeMatch.js';
import { RatioScoringStrategy } from '../src/scoring/RatioScoringStrategy.js';
import { IgnoreStaplesScoringStrategy } from '../src/scoring/IgnoreStaplesScoringStrategy.js';
import { ScoringStrategyRegistry } from '../src/scoring/ScoringStrategyRegistry.js';
import { ValidationError } from '../src/errors/AppError.js';
import { set } from './support/inMemory.js';

const pancakes = new Recipe(1, 'Thin Pancakes', ['Flour', 'Milk', 'Eggs', 'Oil', 'Salt'], ['Oil', 'Salt']);

test('ratio: every ingredient is counted (3/5 = 60 %)', () => {
  const m = new RatioScoringStrategy().score(pancakes, set('Flour', 'Milk', 'Eggs'));
  assert.equal(m.percent, 60);
  assert.deepEqual(m.missing.toArray().sort(), ['oil', 'salt']);
});

test('ignore_staples: pantry staples are not counted (3/3 = 100 %)', () => {
  const m = new IgnoreStaplesScoringStrategy().score(pancakes, set('Flour', 'Milk', 'Eggs'));
  assert.equal(m.percent, 100);
  assert.equal(m.counted, 3);
  assert.deepEqual(m.ignored.toArray().sort(), ['oil', 'salt']);
});

test('ignore_staples: a recipe made only of staples is scored on all of them', () => {
  const r = new Recipe(2, 'Brine', ['Salt', 'Oil'], ['Salt', 'Oil']);
  const m = new IgnoreStaplesScoringStrategy().score(r, set('Salt'));
  assert.equal(m.percent, 50);
});

test('threshold is checked without floating-point error (7/10 >= 70 %)', () => {
  const ten = new Recipe(3, 'Ten', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']);
  const m = new RatioScoringStrategy().score(ten, set('a', 'b', 'c', 'd', 'e', 'f', 'g'));
  assert.equal(m.meetsThreshold(70), true);
  assert.equal(m.meetsThreshold(71), false);
});

test('ordering: 2/3 before 1/2, on a tie fewer missing first', () => {
  const s = new RatioScoringStrategy();
  const a = s.score(new Recipe(1, 'A', ['x', 'y', 'z']), set('x', 'y'));
  const b = s.score(new Recipe(2, 'B', ['x', 'q']), set('x'));
  const c = s.score(new Recipe(3, 'C', ['x', 'y', 'q', 'w']), set('x', 'y'));
  assert.deepEqual([c, b, a].sort(RecipeMatch.compare).map((m) => m.recipe.name), ['A', 'B', 'C']);
});

test('registry: unknown strategy rejected, duplicates not allowed', () => {
  const reg = ScoringStrategyRegistry.createDefault();
  assert.deepEqual(reg.list().map((s) => s.id), ['ratio', 'ignore_staples']);
  assert.throws(() => reg.get('magic'), ValidationError);
  assert.throws(() => reg.register(new RatioScoringStrategy()));
});

test('registry: a new strategy can be added without changing existing ones', () => {
  class OnlyProteinStrategy {
    get id() { return 'protein'; }
    get label() { return 'Protein only'; }
    score(recipe, available) { return new RatioScoringStrategy().score(recipe, available); }
  }
  const reg = ScoringStrategyRegistry.createDefault().register(new OnlyProteinStrategy());
  assert.equal(reg.get('protein').label, 'Protein only');
  assert.equal(reg.get('ratio').id, 'ratio');
});
