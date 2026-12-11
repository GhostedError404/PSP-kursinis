import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, HH } from './support/inMemory.js';
import { bearer } from './support/http.js';

const NEW_USER = {
  email: 'Mia@Example.com',
  password: 'correct horse',
  displayName: 'Mia Novak',
  householdName: 'Novak family',
};

const register = (app, body) => request(app).post('/api/auth/register').send(body);

test('registration creates a new household with the user as owner and logs them in', async () => {
  const app = buildTestApp();
  const res = await register(app, NEW_USER);
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, 'mia@example.com');
  assert.equal(res.body.user.role, 'owner');
  assert.equal(res.body.user.household.name, 'Novak family');
  assert.ok(![HH.PETRAICIAI, HH.KAZLAUSKAI].includes(res.body.user.household.id));

  const hh = res.body.user.household.id;
  const settings = await request(app).get(`/api/households/${hh}/settings`).set(bearer(res.body.token));
  assert.deepEqual(settings.body.settings, { minMatchPercent: 50, scoringStrategy: 'ratio', includePublicRecipes: true });

  const save = await request(app).put(`/api/households/${hh}/settings`).set(bearer(res.body.token)).send({ minMatchPercent: 70 });
  assert.equal(save.status, 200, 'the new owner can change their own settings');
});

test('the registered user can log in afterwards with the same password', async () => {
  const app = buildTestApp();
  await register(app, NEW_USER);
  const login = await request(app).post('/api/auth/login').send({ email: 'mia@example.com', password: 'correct horse' });
  assert.equal(login.status, 200);
  const wrong = await request(app).post('/api/auth/login').send({ email: 'mia@example.com', password: 'wrong password' });
  assert.equal(wrong.status, 401);
});

test('a new household is isolated: no access to other households and no recipes of its own', async () => {
  const app = buildTestApp();
  const { body } = await register(app, NEW_USER);
  const other = await request(app).get(`/api/households/${HH.PETRAICIAI}/recipes`).set(bearer(body.token));
  assert.equal(other.status, 403);
  const own = await request(app).get(`/api/households/${body.user.household.id}/recipes`).set(bearer(body.token));
  assert.deepEqual(own.body.recipes, []);
});

test('an email can be registered only once (case-insensitive) – 409', async () => {
  const app = buildTestApp();
  assert.equal((await register(app, NEW_USER)).status, 201);
  const again = await register(app, { ...NEW_USER, email: 'MIA@example.com', householdName: 'Other' });
  assert.equal(again.status, 409);
  const demo = await register(app, { ...NEW_USER, email: 'jonas@petraiciai.test' });
  assert.equal(demo.status, 409);
});

test('invalid registration input is rejected – 400', async () => {
  const app = buildTestApp();
  const cases = [
    { ...NEW_USER, email: 'not-an-email' },
    { ...NEW_USER, password: 'short' },
    { ...NEW_USER, password: 'ą'.repeat(37) },
    { ...NEW_USER, displayName: '   ' },
    { ...NEW_USER, householdName: undefined },
    { ...NEW_USER, householdName: 'x'.repeat(101) },
  ];
  for (const body of cases) {
    const res = await register(app, body);
    assert.equal(res.status, 400, JSON.stringify(body).slice(0, 80));
  }
});
