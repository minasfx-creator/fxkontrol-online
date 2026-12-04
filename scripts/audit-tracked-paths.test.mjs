import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditTrackedPaths, classify } from './audit-tracked-paths.mjs';

test('reports grandfathered paths separately and rejects new output', () => {
  const result = auditTrackedPaths(['.env', 'src/.env.staging', 'release/new.exe', 'dist/app.js', 'src/ok.ts', '.env.example', 'release/Setup.bat', 'release/new.exe']);
  assert.deepEqual(result.known.map(x => x.file), ['.env']);
  assert.deepEqual(result.newFindings.map(x => x.file), ['src/.env.staging', 'release/new.exe', 'dist/app.js']);
});
test('allows templates and known release source files, not nested build output', () => {
  for (const file of ['.env.sample', 'src/.env.template', 'release/LEIA-ME.txt', 'release/Install-FXKontrol.ps1']) assert.equal(classify(file), null);
  assert.equal(classify('apps/web/node_modules/a/index.js'), 'build-output');
  assert.equal(classify('release/new/app.asar'), 'distribution-output');
  assert.equal(classify('src/.ENV.production'), 'environment');
});
