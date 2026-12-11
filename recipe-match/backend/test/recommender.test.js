import test from 'node:test';
import assert from 'node:assert/strict';
import { Recipe } from '../src/models/Recipe.js';
import { RecipeRecommender } from '../src/services/RecipeRecommender.js';
import { ScoringStrategyRegistry } from '../src/scoring/ScoringStrategyRegistry.js';
import { ValidationError } from '../src/errors/ValidationError.js';
import { InMemorySettingsRepository } from './support/inMemory.js';

class InMemoryRecipeRepository {
  constructor(recipes) {
    this.recipes = recipes;
  }
  async findCandidatesByIngredients(_householdId, available) {
    return this.recipes.filter((r) => r.ingredients.intersect(available).size > 0);
  }
}

const HOUSEHOLD = 1;
const makeRecommender = (recipes) => {
  const recommender = new RecipeRecommender(
    new InMemoryRecipeRepository(recipes),
    new InMemorySettingsRepository(),
    ScoringStrategyRegistry.createDefault()
  );
  return { recommend: (ingredients) => recommender.recommend(HOUSEHOLD, ingredients) };
};

test('Normal case: stew 75 %, mac and cheese not shown', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'Chicken Stew', ['Chicken', 'Rice', 'Carrots', 'Onion']),
    new Recipe(2, 'Mac and Cheese', ['Pasta', 'Cheese']),
  ]);
  const { matches, warning } = await rec.recommend(['Chicken', 'Rice', 'Carrots']);

  assert.equal(matches.length, 1);
  assert.equal(matches[0].recipe.name, 'Chicken Stew');
  assert.equal(matches[0].percent, 75);
  assert.equal(warning, null);
});

test('Edge case: 66 % before 50 %, warning shown', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'Chicken Salad', ['Chicken', 'Rice', 'Cucumber', 'Bell Pepper']),
    new Recipe(2, 'Chicken Stew', ['Chicken', 'Rice', 'Carrots']),
  ]);
  const { matches, warning } = await rec.recommend(['Chicken', 'Rice']);

  assert.deepEqual(matches.map((m) => m.recipe.name), ['Chicken Stew', 'Chicken Salad']);
  assert.deepEqual(matches.map((m) => m.percent), [66, 50]);
  assert.ok(warning);
});

test('Error: empty ingredient list', async () => {
  const rec = makeRecommender([]);
  await assert.rejects(() => rec.recommend([]), ValidationError);
  await assert.rejects(() => rec.recommend(['  ']), ValidationError);
  await assert.rejects(() => rec.recommend(undefined), ValidationError);
});

test('Quality scenario: 3 of 4 ingredients = 75 %', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'Recipe', ['Chicken', 'Rice', 'Onion', 'Carrots']),
  ]);
  const { matches } = await rec.recommend(['Chicken', 'Rice', 'Onion']);
  assert.equal(matches[0].percent, 75);
  assert.deepEqual(matches[0].toJSON().missingIngredients, ['carrots']);
});

test('Equal scores: the recipe missing fewer ingredients comes first', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'A (2/4)', ['a', 'b', 'x', 'y']),
    new Recipe(2, 'B (1/2)', ['a', 'z']),
  ]);
  const { matches } = await rec.recommend(['a', 'b']);
  assert.deepEqual(matches.map((m) => m.recipe.name), ['B (1/2)', 'A (2/4)']);
});

test('Recipes below 50 % are excluded', async () => {
  const rec = makeRecommender([new Recipe(1, 'Long', ['a', 'b', 'c', 'd'])]);
  const { matches } = await rec.recommend(['a']);
  assert.equal(matches.length, 0);
});

test('Case and whitespace do not matter', async () => {
  const rec = makeRecommender([new Recipe(1, 'Mac and Cheese', ['Pasta', 'Cheese'])]);
  const { matches } = await rec.recommend(['  PASTA ', 'cheese']);
  assert.equal(matches[0].percent, 100);
});
