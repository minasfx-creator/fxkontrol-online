import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function auditLockfile(manifest, lock) {
  const root = lock.packages?.[''];
  if (!root) throw new Error('Expected npm lockfile with root package metadata');
  const differences = [];
  for (const field of ['name', 'version']) {
    if (manifest[field] !== root[field]) differences.push({ group: 'metadata', name: field });
    if (manifest[field] !== lock[field]) differences.push({ group: 'lock metadata', name: field });
  }
  for (const group of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    const a = manifest[group] ?? {}, b = root[group] ?? {};
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (a[name] !== b[name]) differences.push({ group, name });
    }
  }
  return differences.sort((a,b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
    const differences = auditLockfile(manifest, lock);
    console.log('Lockfile metadata audit: ' + differences.length + ' differences.');
    for (const item of differences) console.log(item.group + ': ' + item.name);
    if (differences.length && process.argv.includes('--strict')) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
