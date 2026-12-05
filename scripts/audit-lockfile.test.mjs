import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditLockfile } from './audit-lockfile.mjs';

test('accepts matching manifest and lock metadata', () => {
  const p = { name: 'demo', version: '1.0.0', dependencies: { x: '^1.0.0' } };
  assert.deepEqual(auditLockfile(p, { ...p, packages: { '': p } }), []);
});
test('reports missing, extra, and changed dependency declarations', () => {
  const p = { name: 'demo', version: '1.0.0', dependencies: { a: '1', b: '2' } };
  const root = { ...p, dependencies: { a: '2', c: '3' } };
  assert.deepEqual(auditLockfile(p, { ...p, packages: { '': root } }).map(x => x.name), ['a','b','c']);
});
test('reports stale metadata and rejects unsupported lockfile structure', () => {
  const p = { name: 'demo', version: '1' };
  assert.equal(auditLockfile(p, { name: 'old', version: '0', packages: { '': { name: 'old', version: '0' } } }).length, 4);
  assert.throws(() => auditLockfile(p, {}));
});
