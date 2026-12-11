import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, seededRepositories, testClock, HH } from './support/inMemory.js';
import { loginAs, bearer } from './support/http.js';

const base = `/api/households/${HH.PETRAICIAI}`;
const joiner = (inviteCode, email = 'lina@example.com') => ({
  inviteCode,
  email,
  password: 'a long password',
  displayName: 'Lina',
});

async function ownerInvite(app) {
  const jonas = await loginAs(app, 'jonas');
  const res = await request(app).post(`${base}/invites`).set(bearer(jonas));
  assert.equal(res.status, 201);
  assert.match(res.body.invite.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  return { jonas, code: res.body.invite.code };
}

test('a user joins with an invite code as a member of that household', async () => {
  const app = buildTestApp();
  const { code } = await ownerInvite(app);
  const res = await request(app).post('/api/auth/join').send(joiner(code.toLowerCase().replaceAll('-', ' ')));
  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'member');
  assert.equal(res.body.user.household.id, HH.PETRAICIAI);

  const recipes = await request(app).get(`${base}/recipes`).set(bearer(res.body.token));
  assert.ok(recipes.body.recipes.some((r) => r.name === 'Potato Dumplings'), 'sees the household recipes');

  const members = await request(app).get(`${base}/members`).set(bearer(res.body.token));
  assert.ok(members.body.members.some((m) => m.email === 'lina@example.com' && m.role === 'member'));
});

test('a joined member cannot change settings or create invites (403)', async () => {
  const app = buildTestApp();
  const { code } = await ownerInvite(app);
  const { body } = await request(app).post('/api/auth/join').send(joiner(code));
  assert.equal((await request(app).put(`${base}/settings`).set(bearer(body.token)).send({ minMatchPercent: 90 })).status, 403);
  assert.equal((await request(app).post(`${base}/invites`).set(bearer(body.token))).status, 403);
  assert.equal((await request(app).get(`${base}/invites`).set(bearer(body.token))).status, 403);
});

test('an invite code works only once', async () => {
  const app = buildTestApp();
  const { code } = await ownerInvite(app);
  assert.equal((await request(app).post('/api/auth/join').send(joiner(code))).status, 201);
  const second = await request(app).post('/api/auth/join').send(joiner(code, 'someone@example.com'));
  assert.equal(second.status, 400);
  assert.equal(second.body.error, 'Invalid or expired invite code.');
});

test('an invite expires after 7 days', async () => {
  const clock = testClock();
  const app = buildTestApp(seededRepositories(), { clock });
  const { code } = await ownerInvite(app);
  clock.advance(7 * 24 * 60 * 60 * 1000 + 1000);
  assert.equal((await request(app).post('/api/auth/join').send(joiner(code))).status, 400);
});

test('a revoked invite cannot be used and disappears from the list', async () => {
  const app = buildTestApp();
  const { jonas, code } = await ownerInvite(app);
  assert.equal((await request(app).get(`${base}/invites`).set(bearer(jonas))).body.invites.length, 1);
  assert.equal((await request(app).delete(`${base}/invites/${code}`).set(bearer(jonas))).status, 204);
  assert.equal((await request(app).get(`${base}/invites`).set(bearer(jonas))).body.invites.length, 0);
  assert.equal((await request(app).post('/api/auth/join').send(joiner(code))).status, 400);
});

test('an owner cannot create or revoke invites of another household', async () => {
  const app = buildTestApp();
  const { code } = await ownerInvite(app);
  const rasa = await loginAs(app, 'rasa');
  assert.equal((await request(app).post(`${base}/invites`).set(bearer(rasa))).status, 403);
  const kazlauskai = `/api/households/${HH.KAZLAUSKAI}`;
  assert.equal((await request(app).delete(`${kazlauskai}/invites/${code}`).set(bearer(rasa))).status, 404);
  assert.equal((await request(app).post('/api/auth/join').send(joiner(code))).status, 201, 'invite still valid');
});

test('malformed or unknown codes and taken emails are rejected', async () => {
  const app = buildTestApp();
  const { code } = await ownerInvite(app);
  assert.equal((await request(app).post('/api/auth/join').send(joiner('ABC'))).status, 400);
  assert.equal((await request(app).post('/api/auth/join').send(joiner('AAAA-BBBB-CCCC'))).status, 400);
  const taken = await request(app).post('/api/auth/join').send(joiner(code, 'ona@petraiciai.test'));
  assert.equal(taken.status, 409);
  assert.equal((await request(app).post('/api/auth/join').send(joiner(code))).status, 201, 'a failed join does not use up the code');
});
