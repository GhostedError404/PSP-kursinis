import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CASES, fmt, inProcessClient, liveClient, runAll } from '../test/correctness/runCases.js';

const apiIndex = process.argv.indexOf('--api');
const apiUrl = apiIndex > -1 ? process.argv[apiIndex + 1] : null;
const client = apiUrl ? liveClient(apiUrl.replace(/\/$/, '')) : inProcessClient();

const outcomes = await runAll(client);
const passed = outcomes.filter((o) => o.passed).length;
const rate = ((passed / outcomes.length) * 100).toFixed(1);
const k01 = outcomes.find((o) => o.case.id === 'K01');
const k01ok = k01?.passed && k01.actual[0]?.percent === 75;
const success = passed === outcomes.length && k01ok;

const rows = outcomes.map((o) => {
  const expected = o.case.expectedError ? `HTTP ${o.case.expectedError}` : fmt(o.case.expected);
  const actual = o.case.expectedError ? `HTTP ${o.status}` : fmt(o.actual);
  return `| ${o.case.id} | ${o.case.title} | ${o.case.settings.scoringStrategy}, ${o.case.settings.minMatchPercent} %, public catalogue: ${o.case.settings.includePublicRecipes ? 'on' : 'off'} | ${o.case.input.map((i) => `\`${i}\``).join(', ') || '(empty)'} | ${expected} | ${actual} | ${o.passed ? '✅' : '❌ ' + o.diff} |`;
});

const report = `# Correctness test results

- Date: ${new Date().toISOString()}
- Mode: ${client.label}
- Node.js: ${process.version}
- Cases file: \`backend/test/correctness/cases.json\` (expected results calculated by hand)

## Success criterion (from stage I)

1. For the recipe "Chicken, Rice, Onion, Carrots" with the input "Chicken, Rice, Onion" the system calculates **75 %** and ranks it above recipes with lower scores (case K01).
2. In **all** prepared cases the system's result (recipes, percentages, order, warning) matches the hand calculation.

## Result

**${passed} / ${outcomes.length} cases matched (${rate} %).** K01: ${k01ok ? '75 %, ranked first ✅' : '❌'}.

**Conclusion: ${success ? 'target met' : 'target NOT met'}.**

| ID | Case | Settings | Input | Expected | Actual | |
|---|---|---|---|---|---|---|
${rows.join('\n')}
`;

const outDir = new URL('../../docs/rezultatai/', import.meta.url);
mkdirSync(outDir, { recursive: true });
const file = new URL(apiUrl ? 'correctness-mysql.md' : 'correctness.md', outDir);
writeFileSync(file, report);

console.log(`Correctness: ${passed}/${outcomes.length} (${rate} %) – ${success ? 'TARGET MET' : 'TARGET NOT MET'}`);
for (const o of outcomes.filter((x) => !x.passed)) console.log(`  ❌ ${o.case.id}: ${o.diff}`);
console.log(`Report: ${fileURLToPath(file)}`);
process.exit(success ? 0 : 1);
