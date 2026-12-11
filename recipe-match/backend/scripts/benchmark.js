import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const API = arg('--api', 'http://127.0.0.1:8080').replace(/\/$/, '');
const RUNS = Number(arg('--runs', 30));
const WARMUP = 3;
const LIMIT_MS = 2000;
const SIZES = (process.env.BENCH_SIZES ?? '1000,5000,10000').split(',').map(Number);
const INPUT = ['001', '002', '003', '004', '005'].map((n) => `Bench ingredient ${n}`);

async function call(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${data.error}`);
  return data;
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

const results = [];
for (const size of SIZES) {
  const { token, user } = await call('POST', '/api/auth/login', { email: `bench${size}@test`, password: 'demo123' });
  const path = `/api/households/${user.household.id}/recommendations`;
  const recipes = await call('GET', `/api/households/${user.household.id}/recipes`, null, token);

  let shown = 0;
  for (let i = 0; i < WARMUP; i++) await call('POST', path, { ingredients: INPUT }, token);
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    const data = await call('POST', path, { ingredients: INPUT }, token);
    times.push(performance.now() - t0);
    shown = data.results.length;
  }
  times.sort((a, b) => a - b);
  const row = {
    size,
    actualRecipes: recipes.recipes.length,
    shown,
    p50: percentile(times, 50),
    p95: percentile(times, 95),
    max: times.at(-1),
    underLimit: times.filter((t) => t <= LIMIT_MS).length,
  };
  results.push(row);
  console.log(`${size} recipes: p50 ${row.p50.toFixed(0)} ms, p95 ${row.p95.toFixed(0)} ms, max ${row.max.toFixed(0)} ms, ≤2 s: ${row.underLimit}/${RUNS}, shown ${shown}`);
}

const main = results.find((r) => r.size === 10000) ?? results.at(-1);
const success = main.p95 <= LIMIT_MS && main.underLimit === RUNS;

const report = `# Time Behaviour test results

- Date: ${new Date().toISOString()}
- API: ${API} (HTTP → Express → MySQL; with Docker also through nginx)
- Machine: ${os.cpus()[0]?.model ?? '?'}, ${os.cpus().length} cores, ${(os.totalmem() / 2 ** 30).toFixed(0)} GB RAM, ${os.platform()}
- Input: 5 ingredients (${INPUT.join(', ')}) – the most common ones, i.e. the worst case
- Measurements: ${WARMUP} warm-up + ${RUNS} measured requests per size; time is measured on the client from request to the full JSON response

## Success criterion (from stage I)

With 10,000 recipes and 5 ingredients, results are returned **within 2 s**, without errors. Judged by p95 and by how many measurements finished within 2 s.

## Results

| Recipes in household | Recipes shown | p50, ms | p95, ms | max, ms | ≤ 2 s |
|---|---|---|---|---|---|
${results.map((r) => `| ${r.actualRecipes} | ${r.shown} | ${r.p50.toFixed(0)} | ${r.p95.toFixed(0)} | ${r.max.toFixed(0)} | ${r.underLimit}/${RUNS} |`).join('\n')}

**Conclusion: ${success ? `target met – p95 = ${main.p95.toFixed(0)} ms ≤ 2000 ms` : `target NOT met – p95 = ${main.p95.toFixed(0)} ms`}.**
`;

const outDir = new URL('../../docs/rezultatai/', import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL('time-behaviour.md', outDir), report);
console.log(success ? 'TARGET MET' : 'TARGET NOT MET');
process.exit(success ? 0 : 1);
