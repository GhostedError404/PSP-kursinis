import test from 'node:test';
import assert from 'node:assert/strict';
import { Recipe } from '../src/models/Recipe.js';
import { MatchCalculator } from '../src/services/MatchCalculator.js';
import { RecipeRecommender } from '../src/services/RecipeRecommender.js';
import { ValidationError } from '../src/errors/ValidationError.js';

class InMemoryRecipeRepository {
  constructor(recipes) {
    this.recipes = recipes;
  }
  async findCandidatesByIngredients(available) {
    return this.recipes.filter((r) => r.ingredients.intersect(available).size > 0);
  }
}

const makeRecommender = (recipes) =>
  new RecipeRecommender(new InMemoryRecipeRepository(recipes), new MatchCalculator());

test('Įprastas atvejis: troškinys 75 %, makaronai nerodomi', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'Vištienos troškinys', ['Vištiena', 'Ryžiai', 'Morka', 'Svogūnas']),
    new Recipe(2, 'Makaronai su sūriu', ['Makaronai', 'Sūris']),
  ]);
  const { matches, warning } = await rec.recommend(['Vištiena', 'Ryžiai', 'Morka']);

  assert.equal(matches.length, 1);
  assert.equal(matches[0].recipe.name, 'Vištienos troškinys');
  assert.equal(matches[0].percent, 75);
  assert.equal(warning, null);
});

test('Ribinis atvejis: 66 % pirmiau nei 50 %, rodomas įspėjimas', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'Vištienos salotos', ['Vištiena', 'Ryžiai', 'Agurkas', 'Paprika']),
    new Recipe(2, 'Vištienos troškinys', ['Vištiena', 'Ryžiai', 'Morka']),
  ]);
  const { matches, warning } = await rec.recommend(['Vištiena', 'Ryžiai']);

  assert.deepEqual(matches.map((m) => m.recipe.name), ['Vištienos troškinys', 'Vištienos salotos']);
  assert.deepEqual(matches.map((m) => m.percent), [66, 50]);
  assert.ok(warning);
});

test('Klaida: tuščias ingredientų sąrašas', async () => {
  const rec = makeRecommender([]);
  await assert.rejects(() => rec.recommend([]), ValidationError);
  await assert.rejects(() => rec.recommend(['  ']), ValidationError);
  await assert.rejects(() => rec.recommend(undefined), ValidationError);
});

test('Kokybės scenarijus: 3 iš 4 ingredientų = 75 %', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'Receptas', ['Vištiena', 'Ryžiai', 'Svogūnas', 'Morka']),
  ]);
  const { matches } = await rec.recommend(['Vištiena', 'Ryžiai', 'Svogūnas']);
  assert.equal(matches[0].percent, 75);
  assert.deepEqual(matches[0].toJSON().missingIngredients, ['morka']);
});

test('Lygūs balai: pirmiau receptas, kuriam trūksta mažiau ingredientų', async () => {
  const rec = makeRecommender([
    new Recipe(1, 'A (2/4)', ['a', 'b', 'x', 'y']),
    new Recipe(2, 'B (1/2)', ['a', 'z']),
  ]);
  const { matches } = await rec.recommend(['a', 'b']);
  // A: 2/4 = 50 % (trūksta 2); B: 1/2 = 50 % (trūksta 1)
  assert.deepEqual(matches.map((m) => m.recipe.name), ['B (1/2)', 'A (2/4)']);
});

test('Receptai žemiau 50 % neįtraukiami', async () => {
  const rec = makeRecommender([new Recipe(1, 'Ilgas', ['a', 'b', 'c', 'd'])]);
  const { matches } = await rec.recommend(['a']); // 25 %
  assert.equal(matches.length, 0);
});

test('Raidžių dydis ir tarpai neturi įtakos', async () => {
  const rec = makeRecommender([new Recipe(1, 'Makaronai su sūriu', ['Makaronai', 'Sūris'])]);
  const { matches } = await rec.recommend(['  MAKARONAI ', 'sūris']);
  assert.equal(matches[0].percent, 100);
});
