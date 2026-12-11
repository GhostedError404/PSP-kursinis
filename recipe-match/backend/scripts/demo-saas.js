const i = process.argv.indexOf('--api');
const API = (i > -1 ? process.argv[i + 1] : 'http://localhost:8080').replace(/\/$/, '');

async function call(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, servedBy: res.headers.get('x-served-by'), body: await res.json().catch(() => null) };
}
const login = async (email) => (await call('POST', '/api/auth/login', { email, password: 'demo123' })).body;
const show = (label, res) =>
  console.log(`  ${label}: HTTP ${res.status}${res.body?.error ? ` – ${res.body.error}` : ''}`);
const list = (res) => {
  const all = res.body.results.map((r) => `${r.name}${r.isPublic ? '*' : ''} ${r.percent} %`);
  const more = all.length > 5 ? ` … (${all.length} in total)` : '';
  return (all.slice(0, 5).join(', ') || '(none)') + more;
};

const jonas = await login('jonas@petraiciai.test');
const ona = await login('ona@petraiciai.test');
const rasa = await login('rasa@kazlauskai.test');
const P = jonas.user.household.id;
const K = rasa.user.household.id;

console.log(`\n1. Login`);
console.log(`  ${jonas.user.displayName} – ${jonas.user.household.name} (#${P}), role ${jonas.user.role}`);
console.log(`  ${ona.user.displayName} – ${ona.user.household.name} (#${P}), role ${ona.user.role}`);
console.log(`  ${rasa.user.displayName} – ${rasa.user.household.name} (#${K}), role ${rasa.user.role}`);

console.log(`\n2. Jonas (household #${P}) tries to access household #${K}'s data`);
show(`GET  /households/${K}/recipes`, await call('GET', `/api/households/${K}/recipes`, null, jonas.token));
show(`PUT  /households/${K}/settings`, await call('PUT', `/api/households/${K}/settings`, { minMatchPercent: 99 }, jonas.token));
const theirs = await call('GET', `/api/households/${K}/recipes`, null, rasa.token);
const foreignId = theirs.body.recipes.find((r) => r.name === 'Cold Beetroot Soup').id;
show(`GET  /households/${P}/recipes/${foreignId} (a Kazlauskas family recipe)`, await call('GET', `/api/households/${P}/recipes/${foreignId}`, null, jonas.token));
show('no token', await call('GET', `/api/households/${P}/recipes`));

console.log(`\n3. Roles within the same household (#${P})`);
show('Ona (member) PUT settings', await call('PUT', `/api/households/${P}/settings`, { minMatchPercent: 60 }, ona.token));
show('Ona (member) POST recipes', await call('POST', `/api/households/${P}/recipes`, { name: 'X', ingredients: ['Y'] }, ona.token));
const original = (await call('GET', `/api/households/${P}/settings`, null, jonas.token)).body.settings;
show('Jonas (owner) PUT settings', await call('PUT', `/api/households/${P}/settings`, original, jonas.token));

console.log(`\n4. Effect of one tenant's setting (input: Flour, Milk, Eggs)`);
const input = { ingredients: ['Flour', 'Milk', 'Eggs'] };
const search = (hh, token) => call('POST', `/api/households/${hh}/recommendations`, input, token);
console.log(`  BEFORE  Petraitis:  ${list(await search(P, jonas.token))}`);
console.log(`  BEFORE  Kazlauskas: ${list(await search(K, rasa.token))}`);
await call('PUT', `/api/households/${P}/settings`, { scoringStrategy: 'ignore_staples' }, jonas.token);
console.log(`  Jonas switched the Petraitis family's strategy to "ignore_staples"`);
const after = await search(P, jonas.token);
console.log(`  AFTER   Petraitis:  ${list(after)}`);
console.log(`  AFTER   Kazlauskas: ${list(await search(K, rasa.token))}`);

console.log('  (* = public catalogue recipe)');
console.log(`\n5. Request served by container: ${after.servedBy}`);
await call('PUT', `/api/households/${P}/settings`, original, jonas.token);
console.log(`\nSettings restored: ${JSON.stringify(original)}\n`);
