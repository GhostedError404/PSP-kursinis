import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, seededRepositories, HH } from './support/inMemory.js';
import { loginAs, bearer } from './support/http.js';

test('a token issued by instance A works on instance B', async () => {
  const sharedDb = seededRepositories();
  const instanceA = buildTestApp(sharedDb);
  const instanceB = buildTestApp(sharedDb);

  const token = await loginAs(instanceA, 'jonas');

  await request(instanceA)
    .put(`/api/households/${HH.PETRAICIAI}/settings`)
    .set(bearer(token))
    .send({ minMatchPercent: 75 });

  const res = await request(instanceB)
    .post(`/api/households/${HH.PETRAICIAI}/recommendations`)
    .set(bearer(token))
    .send({ ingredients: ['Chicken', 'Rice', 'Carrots'] });

  assert.equal(res.status, 200);
  assert.equal(res.body.settings.minMatchPercent, 75, 'B sees the setting written by A through the DB, not through memory');
  assert.deepEqual(res.body.results.map((r) => r.name), ['Chicken Stew']);
});

test('the same request twice gives the same result (no hidden state)', async () => {
  const app = buildTestApp();
  const token = await loginAs(app, 'ona');
  const send = () =>
    request(app)
      .post(`/api/households/${HH.PETRAICIAI}/recommendations`)
      .set(bearer(token))
      .send({ ingredients: ['Potatoes', 'Carrots'] });
  const first = await send();
  const second = await send();
  assert.deepEqual(second.body, first.body);
});
