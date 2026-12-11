import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildTestApp, seededRepositories } from './support/inMemory.js';
import { loadConfig } from '../src/config/env.js';
import { initPlan } from '../src/db/initPlan.js';

const env = { DB_USER: 'app', DB_NAME: 'recipes_match', JWT_SECRET: 'x'.repeat(32) };

test('GET /api/config tells the frontend whether demo mode is on', async () => {
  assert.deepEqual((await request(buildTestApp(seededRepositories(), { demoMode: true })).get('/api/config')).body, { demoMode: true });
  assert.deepEqual((await request(buildTestApp()).get('/api/config')).body, { demoMode: false });
});

test('demo mode is off unless DEMO_MODE=true', () => {
  assert.equal(loadConfig(env).demoMode, false);
  assert.equal(loadConfig({ ...env, DEMO_MODE: 'yes' }).demoMode, false);
  assert.equal(loadConfig({ ...env, DEMO_MODE: 'true' }).demoMode, true);
});

test('TRUST_PROXY defaults to one proxy hop and is validated', () => {
  assert.equal(loadConfig(env).trustProxy, 1);
  assert.equal(loadConfig({ ...env, TRUST_PROXY: '2' }).trustProxy, 2);
  assert.equal(loadConfig({ ...env, TRUST_PROXY: 'false' }).trustProxy, false);
  assert.throws(() => loadConfig({ ...env, TRUST_PROXY: 'lots' }), /TRUST_PROXY/);
});

test('a fresh database gets demo data only in demo mode', () => {
  const migrations = ['001_registration.sql'];
  assert.deepEqual(initPlan({ demoMode: false, alreadyInitialised: false, ifEmpty: true, migrations }).files, [
    'schema.sql',
    'public-recipes.sql',
    'migrations/001_registration.sql',
  ]);
  assert.deepEqual(initPlan({ demoMode: true, alreadyInitialised: false, ifEmpty: true, migrations }).files, [
    'schema.sql',
    'public-recipes.sql',
    'seed-demo.sql',
    'migrations/001_registration.sql',
  ]);
});

test('an existing database is never reset, but migrations still run', () => {
  const plan = initPlan({ demoMode: true, alreadyInitialised: true, ifEmpty: true, migrations: ['002_b.sql', '001_a.sql', 'README'] });
  assert.equal(plan.skippedBase, true);
  assert.deepEqual(plan.files, ['migrations/001_a.sql', 'migrations/002_b.sql']);
});
