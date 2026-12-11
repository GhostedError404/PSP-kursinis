import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, HH } from './support/inMemory.js';
import { loginAs, bearer } from './support/http.js';

test('no token – 401', async () => {
  const app = buildTestApp();
  const res = await request(app).get(`/api/households/${HH.PETRAICIAI}/recipes`);
  assert.equal(res.status, 401);
});

test('forged token – 401', async () => {
  const app = buildTestApp();
  const res = await request(app)
    .get(`/api/households/${HH.PETRAICIAI}/recipes`)
    .set(bearer('eyJhbGciOiJIUzI1NiJ9.eyJoaWQiOjJ9.netikras'));
  assert.equal(res.status, 401);
});

test('changing the household id in the URL – 403 (read and write)', async () => {
  const app = buildTestApp();
  const token = await loginAs(app, 'jonas');

  const read = await request(app).get(`/api/households/${HH.KAZLAUSKAI}/recipes`).set(bearer(token));
  assert.equal(read.status, 403);

  const search = await request(app)
    .post(`/api/households/${HH.KAZLAUSKAI}/recommendations`)
    .set(bearer(token))
    .send({ ingredients: ['Beetroot'] });
  assert.equal(search.status, 403);

  const write = await request(app)
    .put(`/api/households/${HH.KAZLAUSKAI}/settings`)
    .set(bearer(token))
    .send({ minMatchPercent: 90 });
  assert.equal(write.status, 403);

  const create = await request(app)
    .post(`/api/households/${HH.KAZLAUSKAI}/recipes`)
    .set(bearer(token))
    .send({ name: 'Intruder recipe', ingredients: ['x'] });
  assert.equal(create.status, 403);
});

test('another household\'s recipe id under your own household – 404, cannot delete', async () => {
  const app = buildTestApp();
  const rasa = await loginAs(app, 'rasa');
  const kazlauskai = await request(app).get(`/api/households/${HH.KAZLAUSKAI}/recipes`).set(bearer(rasa));
  const coldSoup = kazlauskai.body.recipes.find((r) => r.name === 'Cold Beetroot Soup');

  const jonas = await loginAs(app, 'jonas');
  const read = await request(app)
    .get(`/api/households/${HH.PETRAICIAI}/recipes/${coldSoup.id}`)
    .set(bearer(jonas));
  assert.equal(read.status, 404);

  const del = await request(app)
    .delete(`/api/households/${HH.PETRAICIAI}/recipes/${coldSoup.id}`)
    .set(bearer(jonas));
  assert.equal(del.status, 404);

  const still = await request(app)
    .get(`/api/households/${HH.KAZLAUSKAI}/recipes/${coldSoup.id}`)
    .set(bearer(rasa));
  assert.equal(still.status, 200);
});

test('search returns only the household\'s own recipes', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  const res = await request(app)
    .post(`/api/households/${HH.PETRAICIAI}/recommendations`)
    .set(bearer(jonas))
    .send({ ingredients: ['Beetroot', 'Kefir', 'Cucumber', 'Eggs', 'Dill'] });
  assert.equal(res.status, 200);
  assert.ok(!res.body.results.some((r) => r.name === 'Cold Beetroot Soup'));
});

test('ingredient list – only from the household\'s own recipes', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  const res = await request(app).get(`/api/households/${HH.PETRAICIAI}/ingredients`).set(bearer(jonas));
  assert.ok(res.body.ingredients.includes('Sour Cream'));
  assert.ok(!res.body.ingredients.includes('Beetroot'));
});

test('household_id in the request body is ignored – the recipe is created in your own household', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  const created = await request(app)
    .post(`/api/households/${HH.PETRAICIAI}/recipes`)
    .set(bearer(jonas))
    .send({ name: 'Potato Pudding', ingredients: ['Potatoes', 'Onion'], householdId: HH.KAZLAUSKAI });
  assert.equal(created.status, 201);

  const rasa = await loginAs(app, 'rasa');
  const theirs = await request(app).get(`/api/households/${HH.KAZLAUSKAI}/recipes`).set(bearer(rasa));
  assert.ok(!theirs.body.recipes.some((r) => r.name === 'Potato Pudding'));
});
