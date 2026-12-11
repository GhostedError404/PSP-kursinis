import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, seededRepositories, HH } from './support/inMemory.js';
import { loginAs, bearer } from './support/http.js';

const app = () => buildTestApp(seededRepositories({ withPublic: true }));
const names = (res) => res.body.results.map((r) => r.name);

test('the catalogue can be browsed without logging in; the detail view has instructions', async () => {
  const a = app();
  const list = await request(a).get('/api/catalog?q=pan');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.recipes.map((r) => r.name), ['Pancakes']);
  assert.equal(list.body.recipes[0].instructions, undefined, 'the list does not include instructions');

  const detail = await request(a).get(`/api/catalog/${list.body.recipes[0].id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.recipe.instructions, 'How to make Pancakes.');
  assert.equal(detail.body.recipe.isPublic, true);

  const cats = await request(a).get('/api/catalog/categories');
  assert.deepEqual(cats.body.categories.map((c) => c.name), ['Beef', 'Chicken', 'Dessert']);
});

test('a household recipe cannot be read through the catalogue (404)', async () => {
  const a = app();
  const jonas = await loginAs(a, 'jonas');
  const own = await request(a).get(`/api/households/${HH.PETRAICIAI}/recipes`).set(bearer(jonas));
  const res = await request(a).get(`/api/catalog/${own.body.recipes[0].id}`);
  assert.equal(res.status, 404);
});

test('public catalogue recipes are found by both households', async () => {
  const a = app();
  for (const [user, hh] of [['jonas', HH.PETRAICIAI], ['rasa', HH.KAZLAUSKAI]]) {
    const token = await loginAs(a, user);
    const res = await request(a)
      .post(`/api/households/${hh}/recommendations`)
      .set(bearer(token))
      .send({ ingredients: ['Chicken', 'Rice', 'Eggs'] });
    assert.ok(names(res).includes('Chicken Fried Rice'), user);
    const r = res.body.results.find((x) => x.name === 'Chicken Fried Rice');
    assert.equal(r.isPublic, true);
    assert.equal(r.percent, 60);
  }
});

test('turning off the public catalogue changes only that household\'s search', async () => {
  const a = app();
  const jonas = await loginAs(a, 'jonas');
  const rasa = await loginAs(a, 'rasa');
  const input = { ingredients: ['Flour', 'Milk', 'Eggs'] };

  await request(a).put(`/api/households/${HH.PETRAICIAI}/settings`).set(bearer(jonas)).send({ includePublicRecipes: false });

  const p = await request(a).post(`/api/households/${HH.PETRAICIAI}/recommendations`).set(bearer(jonas)).send(input);
  const k = await request(a).post(`/api/households/${HH.KAZLAUSKAI}/recommendations`).set(bearer(rasa)).send(input);
  assert.deepEqual(names(p), ['Thin Pancakes', 'Cheese Omelette']);
  assert.deepEqual(names(k), ['Pancakes', 'Thin Pancakes', 'Cheese Omelette']);

  const ingredients = await request(a).get(`/api/households/${HH.PETRAICIAI}/ingredients`).set(bearer(jonas));
  assert.ok(!ingredients.body.ingredients.includes('Soy Sauce'));
});

test('a public recipe cannot be deleted through the household API (404)', async () => {
  const a = app();
  const jonas = await loginAs(a, 'jonas');
  const pub = (await request(a).get('/api/catalog?q=Beef')).body.recipes[0];
  const del = await request(a).delete(`/api/households/${HH.PETRAICIAI}/recipes/${pub.id}`).set(bearer(jonas));
  assert.equal(del.status, 404);
  assert.equal((await request(a).get(`/api/catalog/${pub.id}`)).status, 200);
});

test('the owner adds a recipe with instructions', async () => {
  const a = app();
  const jonas = await loginAs(a, 'jonas');
  const created = await request(a)
    .post(`/api/households/${HH.PETRAICIAI}/recipes`)
    .set(bearer(jonas))
    .send({ name: 'Potato Pudding', ingredients: ['Potatoes', 'Onion'], instructions: '  Grate and bake for 1 hour.  ' });
  assert.equal(created.status, 201);
  assert.equal(created.body.recipe.instructions, 'Grate and bake for 1 hour.');
  assert.equal(created.body.recipe.isPublic, false);

  const tooLong = await request(a)
    .post(`/api/households/${HH.PETRAICIAI}/recipes`)
    .set(bearer(jonas))
    .send({ name: 'X', ingredients: ['Y'], instructions: 'a'.repeat(5001) });
  assert.equal(tooLong.status, 400);
});

test('includePublicRecipes must be a boolean', async () => {
  const a = app();
  const jonas = await loginAs(a, 'jonas');
  const res = await request(a).put(`/api/households/${HH.PETRAICIAI}/settings`).set(bearer(jonas)).send({ includePublicRecipes: 'taip' });
  assert.equal(res.status, 400);
});
