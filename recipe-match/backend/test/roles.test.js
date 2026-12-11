import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, HH } from './support/inMemory.js';
import { loginAs, bearer } from './support/http.js';

const url = (path) => `/api/households/${HH.PETRAICIAI}${path}`;

test('member can search and read', async () => {
  const app = buildTestApp();
  const ona = await loginAs(app, 'ona');
  const search = await request(app).post(url('/recommendations')).set(bearer(ona)).send({ ingredients: ['Chicken'] });
  assert.equal(search.status, 200);
  const settings = await request(app).get(url('/settings')).set(bearer(ona));
  assert.equal(settings.status, 200);
});

test('member cannot change settings (403), owner can (200)', async () => {
  const app = buildTestApp();
  const ona = await loginAs(app, 'ona');
  const denied = await request(app).put(url('/settings')).set(bearer(ona)).send({ minMatchPercent: 80 });
  assert.equal(denied.status, 403);

  const jonas = await loginAs(app, 'jonas');
  const allowed = await request(app).put(url('/settings')).set(bearer(jonas)).send({ minMatchPercent: 80 });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.settings.minMatchPercent, 80);
});

test('member cannot create or delete recipes (403)', async () => {
  const app = buildTestApp();
  const ona = await loginAs(app, 'ona');
  const create = await request(app).post(url('/recipes')).set(bearer(ona)).send({ name: 'X', ingredients: ['y'] });
  assert.equal(create.status, 403);

  const list = await request(app).get(url('/recipes')).set(bearer(ona));
  const del = await request(app).delete(url(`/recipes/${list.body.recipes[0].id}`)).set(bearer(ona));
  assert.equal(del.status, 403);
});

test('owner creates and deletes a recipe', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  const created = await request(app)
    .post(url('/recipes'))
    .set(bearer(jonas))
    .send({ name: 'Potato Pudding', ingredients: ['Potatoes', 'Onion', 'potatoes', ' '] });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.recipe.ingredients, ['Potatoes', 'Onion']);

  const del = await request(app).delete(url(`/recipes/${created.body.recipe.id}`)).set(bearer(jonas));
  assert.equal(del.status, 204);
});

test('invalid settings are rejected (400)', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  for (const body of [{ minMatchPercent: 0 }, { minMatchPercent: 101 }, { minMatchPercent: 55.5 }, { scoringStrategy: 'magic' }]) {
    const res = await request(app).put(url('/settings')).set(bearer(jonas)).send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
});

test('wrong password – 401', async () => {
  const app = buildTestApp();
  const res = await request(app).post('/api/auth/login').send({ email: 'jonas@petraiciai.test', password: 'blogas' });
  assert.equal(res.status, 401);
});
