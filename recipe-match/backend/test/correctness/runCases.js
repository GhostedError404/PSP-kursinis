import { readFileSync } from 'node:fs';
import { HH, USERS, DEMO_PASSWORD } from '../support/inMemory.js';

export const CASES = JSON.parse(
  readFileSync(new URL('./cases.json', import.meta.url), 'utf8')
).cases;

export function inProcessClient() {
  return {
    label: 'in-process (Express + in-memory repositories)',
    async run(fn) {
      const { default: request } = await import('supertest');
      const { buildTestApp } = await import('../support/inMemory.js');
      return fn(supertestTransport(request, buildTestApp()));
    },
  };
}

export function liveClient(baseUrl) {
  return {
    label: `running system ${baseUrl} (MySQL)`,
    async run(fn) {
      return fn(fetchTransport(baseUrl));
    },
  };
}

function supertestTransport(request, app) {
  return {
    post: async (path, body, token) => {
      const req = request(app).post(path).send(body);
      if (token) req.set('Authorization', `Bearer ${token}`);
      const res = await req;
      return { status: res.status, body: res.body };
    },
    put: async (path, body, token) => {
      const res = await request(app).put(path).set('Authorization', `Bearer ${token}`).send(body);
      return { status: res.status, body: res.body };
    },
    get: async (path, token) => {
      const res = await request(app).get(path).set('Authorization', `Bearer ${token}`);
      return { status: res.status, body: res.body };
    },
  };
}

function fetchTransport(baseUrl) {
  const call = async (method, path, body, token) => {
    const res = await fetch(baseUrl + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  return {
    post: (path, body, token) => call('POST', path, body, token),
    put: (path, body, token) => call('PUT', path, body, token),
    get: (path, token) => call('GET', path, undefined, token),
  };
}

export async function runAll(client) {
  return client.run(async (http) => {
    const base = `/api/households/${HH.PETRAICIAI}`;
    const login = await http.post('/api/auth/login', { email: USERS.jonas.email, password: DEMO_PASSWORD });
    if (login.status !== 200) throw new Error(`Login failed: ${login.status}`);
    const token = login.body.token;
    const original = (await http.get(`${base}/settings`, token)).body.settings;

    const outcomes = [];
    try {
      for (const c of CASES) {
        const put = await http.put(`${base}/settings`, c.settings, token);
        if (put.status !== 200) throw new Error(`${c.id}: could not apply ${JSON.stringify(c.settings)}`);
        const res = await http.post(`${base}/recommendations`, { ingredients: c.input }, token);
        outcomes.push(compare(c, res));
      }
    } finally {
      await http.put(`${base}/settings`, original, token);
    }
    return outcomes;
  });
}

function compare(c, res) {
  if (c.expectedError) {
    const passed = res.status === c.expectedError;
    return { case: c, status: res.status, actual: [], passed, diff: passed ? null : `expected ${c.expectedError}, got ${res.status}` };
  }
  if (res.status !== 200) {
    return { case: c, status: res.status, actual: [], passed: false, diff: `HTTP ${res.status}: ${res.body?.error}` };
  }
  const actual = res.body.results.map((r) => ({ name: r.name, percent: r.percent }));
  const expected = c.expected.map((e) => ({ name: e.name, percent: e.percent }));
  const sameList = JSON.stringify(actual) === JSON.stringify(expected);
  const sameWarning = Boolean(res.body.warning) === c.warning;
  const passed = sameList && sameWarning;
  let diff = null;
  if (!sameList) diff = `expected ${fmt(expected)}; got ${fmt(actual)}`;
  else if (!sameWarning) diff = `warning: expected ${c.warning}, got ${Boolean(res.body.warning)}`;
  return { case: c, status: res.status, actual, warning: res.body.warning, passed, diff };
}

export const fmt = (list) => (list.length === 0 ? '(empty)' : list.map((r) => `${r.name} ${r.percent} %`).join(', '));
