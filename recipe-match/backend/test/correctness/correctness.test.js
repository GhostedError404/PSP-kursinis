import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, inProcessClient, runAll } from './runCases.js';

test(`Correctness: all ${CASES.length} cases match the hand calculations`, async (t) => {
  const outcomes = await runAll(inProcessClient());
  for (const o of outcomes) {
    await t.test(`${o.case.id} ${o.case.title}`, () => {
      assert.ok(o.passed, o.diff ?? '');
    });
  }
  assert.equal(outcomes.filter((o) => o.passed).length, CASES.length);
});
