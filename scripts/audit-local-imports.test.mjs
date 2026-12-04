import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { auditLocalImports, compareImportBaseline } from './audit-local-imports.mjs';

test('resolves local imports and reports missing static, type, re-export and dynamic imports', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'fxk-import-audit-'));
  try {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'tsconfig.app.json'), JSON.stringify({
      compilerOptions: { module: 'ESNext', moduleResolution: 'bundler', paths: { '@/*': ['./src/*'] } },
      include: ['src']
    }));
    writeFileSync(path.join(root, 'src', 'ok.ts'), 'export const ok = 1;');
    writeFileSync(path.join(root, 'src', 'image.svg'), '<svg/>');
    writeFileSync(path.join(root, 'src', 'entry.ts'), [
      "import { ok } from './ok';",
      "import '@/image.svg?raw';",
      "import 'external-package';",
      "export { x } from './missing-export';",
      "type T = import('@/missing-type').T;",
      "const lazy = import('./missing-dynamic');",
      "import './missing-static';"
    ].join('\n'));
    const result = auditLocalImports(path.join(root, 'tsconfig.app.json'));
    assert.equal(result.scanned, 2);
    assert.deepEqual(result.missing.map(item => [item.line, item.specifier]), [
      [4, './missing-export'], [5, '@/missing-type'], [6, './missing-dynamic'], [7, './missing-static']
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('baseline detects different broken references even when totals stay equal', () => {
  const a = { file: 'src/a.ts', specifier: './missing' };
  const b = { file: 'src/b.ts', specifier: './missing' };
  assert.deepEqual(compareImportBaseline([{ ...a, line: 50 }], [a]), { added: [], resolved: 0 });
  assert.deepEqual(compareImportBaseline([b], [a]), { added: [b], resolved: 1 });
  assert.deepEqual(compareImportBaseline([a, a], [a]), { added: [a], resolved: 0 });
  assert.deepEqual(compareImportBaseline([], [a]), { added: [], resolved: 1 });
});
