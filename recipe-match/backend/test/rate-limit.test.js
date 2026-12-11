import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, seededRepositories, testClock, DEMO_PASSWORD } from './support/inMemory.js';
import { RATE_LIMITS } from '../src/security/RateLimiter.js';

const login = (app, email, password) => request(app).post('/api/auth/login').send({ email, password });

test('after 10 failed logins for one email, further attempts get 429 with Retry-After', async () => {
  const app = buildTestApp();
  for (let i = 0; i < RATE_LIMITS.loginPerEmail.max; i++) {
    assert.equal((await login(app, 'jonas@petraiciai.test', 'wrong')).status, 401);
  }
  const blocked = await login(app, 'jonas@petraiciai.test', DEMO_PASSWORD);
  assert.equal(blocked.status, 429, 'even the correct password is refused while blocked');
  assert.ok(Number(blocked.headers['retry-after']) > 0);

  assert.equal((await login(app, 'ona@petraiciai.test', DEMO_PASSWORD)).status, 200, 'other accounts are unaffected');
});

test('the block lifts when the 15-minute window ends', async () => {
  const clock = testClock('2026-12-11T10:00:00Z');
  const app = buildTestApp(seededRepositories(), { clock });
  for (let i = 0; i < RATE_LIMITS.loginPerEmail.max; i++) await login(app, 'jonas@petraiciai.test', 'wrong');
  assert.equal((await login(app, 'jonas@petraiciai.test', DEMO_PASSWORD)).status, 429);
  clock.advance(RATE_LIMITS.loginPerEmail.windowMs);
  assert.equal((await login(app, 'jonas@petraiciai.test', DEMO_PASSWORD)).status, 200);
});

test('successful logins are not counted', async () => {
  const app = buildTestApp();
  for (let i = 0; i < RATE_LIMITS.loginPerEmail.max + 5; i++) {
    assert.equal((await login(app, 'jonas@petraiciai.test', DEMO_PASSWORD)).status, 200);
  }
});

test('failed logins across many emails from one IP are limited per IP', async () => {
  const app = buildTestApp();
  for (let i = 0; i < RATE_LIMITS.loginPerIp.max; i++) {
    assert.equal((await login(app, `user${i}@example.com`, 'wrong')).status, 401);
  }
  assert.equal((await login(app, 'fresh@example.com', 'wrong')).status, 429);
});

test('sign-ups and joins share a per-IP hourly limit', async () => {
  const app = buildTestApp();
  for (let i = 0; i < RATE_LIMITS.signupPerIp.max; i++) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: `new${i}@example.com`, password: 'long enough', displayName: 'N', householdName: `H${i}` });
    assert.equal(res.status, 201);
  }
  const blocked = await request(app).post('/api/auth/join').send({ inviteCode: 'AAAA-BBBB-CCCC', email: 'x@example.com', password: 'long enough', displayName: 'X' });
  assert.equal(blocked.status, 429);
});

test('two API instances sharing one store share the limits (stateless API)', async () => {
  const repos = seededRepositories();
  const a = buildTestApp(repos);
  const b = buildTestApp(repos);
  for (let i = 0; i < RATE_LIMITS.loginPerEmail.max; i++) await login(i % 2 ? a : b, 'jonas@petraiciai.test', 'wrong');
  assert.equal((await login(a, 'jonas@petraiciai.test', DEMO_PASSWORD)).status, 429);
  assert.equal((await login(b, 'jonas@petraiciai.test', DEMO_PASSWORD)).status, 429);
});
