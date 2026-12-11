import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, HH } from './support/inMemory.js';
import { loginAs, bearer } from './support/http.js';

const search = (app, token, hh, ingredients) =>
  request(app).post(`/api/households/${hh}/recommendations`).set(bearer(token)).send({ ingredients });

const summary = (res) => res.body.results.map((r) => `${r.name} ${r.percent}%`);

test('the Petraitis family switches on ignore_staples – only their results change', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  const rasa = await loginAs(app, 'rasa');
  const input = ['Flour', 'Milk', 'Eggs'];

  const before1 = summary(await search(app, jonas, HH.PETRAICIAI, input));
  const before2 = summary(await search(app, rasa, HH.KAZLAUSKAI, input));
  assert.deepEqual(before1, ['Thin Pancakes 60%', 'Cheese Omelette 50%']);
  assert.deepEqual(before2, before1);

  await request(app)
    .put(`/api/households/${HH.PETRAICIAI}/settings`)
    .set(bearer(jonas))
    .send({ scoringStrategy: 'ignore_staples' });

  const after1 = summary(await search(app, jonas, HH.PETRAICIAI, input));
  const after2 = summary(await search(app, rasa, HH.KAZLAUSKAI, input));
  assert.deepEqual(after1, ['Thin Pancakes 100%', 'Cheese Omelette 66%']);
  assert.deepEqual(after2, before2, 'Kazlauskas results must not change');
});

test('the Kazlauskas family raises the threshold to 75 % – Petraitis results stay the same', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  const rasa = await loginAs(app, 'rasa');
  const input = ['Chicken', 'Rice', 'Carrots'];

  const before1 = summary(await search(app, jonas, HH.PETRAICIAI, input));
  assert.deepEqual(before1, [
    'Chicken Stew 75%',
    'Chicken Salad 50%',
    'Chicken Pilaf 50%',
  ]);

  await request(app).put(`/api/households/${HH.KAZLAUSKAI}/settings`).set(bearer(rasa)).send({ minMatchPercent: 75 });

  const after2 = summary(await search(app, rasa, HH.KAZLAUSKAI, input));
  assert.deepEqual(after2, ['Chicken Stew 75%']);
  assert.deepEqual(summary(await search(app, jonas, HH.PETRAICIAI, input)), before1);
});

test('the response includes the applied settings', async () => {
  const app = buildTestApp();
  const jonas = await loginAs(app, 'jonas');
  const res = await search(app, jonas, HH.PETRAICIAI, ['Chicken']);
  assert.deepEqual(res.body.settings, { minMatchPercent: 50, scoringStrategy: 'ratio', includePublicRecipes: true });
});
