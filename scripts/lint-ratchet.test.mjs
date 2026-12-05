import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { compare, countErrors } from './lint-ratchet.mjs';

test('a new file with errors is a regression', () => {
  const { regressions } = compare({ 'a.ts': 2 }, { 'a.ts': 2, 'b.ts': 1 });
  assert.deepEqual(regressions, [{ file: 'b.ts', allowed: 0, now: 1 }]);
});

test('more errors in a known file is a regression', () => {
  assert.equal(compare({ 'a.ts': 2 }, { 'a.ts': 3 }).regressions.length, 1);
});

test('the baseline only tightens', () => {
  const { regressions, tightened } = compare({ 'a.ts': 5, 'b.ts': 1 }, { 'a.ts': 3 });
  assert.equal(regressions.length, 0);
  assert.deepEqual(tightened, { 'a.ts': 3 });
});

test('counts only files with errors, with posix paths', () => {
  const root = path.resolve('/repo');
  const counts = countErrors([
    { filePath: path.join(root, 'src', 'x.ts'), errorCount: 2 },
    { filePath: path.join(root, 'src', 'y.ts'), errorCount: 0 },
  ], root);
  assert.deepEqual(counts, { 'src/x.ts': 2 });
});
