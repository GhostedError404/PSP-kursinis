import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env.js';

const base = { DB_USER: 'app', DB_NAME: 'recipes_match', JWT_SECRET: 'x'.repeat(32) };

test('configuration is read from environment variables', () => {
  const c = loadConfig({ ...base, DB_HOST: 'db', PORT: '8080', DB_PASSWORD: 'p' });
  assert.equal(c.db.host, 'db');
  assert.equal(c.port, 8080);
  assert.equal(c.db.password, 'p');
});

test('the server refuses to start when required variables are missing', () => {
  assert.throws(() => loadConfig({}), /DB_USER, DB_NAME, JWT_SECRET/);
  assert.throws(() => loadConfig({ ...base, JWT_SECRET: 'short' }), /16/);
});
