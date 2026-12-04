import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Temporary, exact-path exceptions. Never add new exceptions to bypass CI.
export const legacy = new Set([
  '.env', '.env.development', '.env.production',
  'release/.icon-ico/icon.ico', 'release/builder-debug.yml',
  'release/fxkontrol-1.0.0-x64.nsis.7z',
  'release/fxkontrol-1.0.0-x64.nsis/resources/app.asar',
  'release/fxkontrol-1.0.0-x64.nsis/resources/elevate.exe',
  'release/win-unpacked/resources/app.asar'
]);

export function classify(file) {
  const parts = file.split('/');
  const name = parts.at(-1);
  if (/^\.env(?:\.|$)/i.test(name) && !/^\.env\.(?:example|sample|template)$/i.test(name)) return 'environment';
  if (parts.some(p => ['node_modules', 'dist', 'dist-ssr'].includes(p.toLowerCase()))) return 'build-output';
  if (parts[0].toLowerCase() === 'release') {
    if (['release/Install-FXKontrol.ps1', 'release/LEIA-ME.txt', 'release/Setup.bat'].includes(file)) return null;
    return 'distribution-output';
  }
  return null;
}

export function auditTrackedPaths(files, exceptions = legacy) {
  const known = [], newFindings = [];
  for (const file of new Set(files)) {
    const category = classify(file);
    if (!category) continue;
    (exceptions.has(file) ? known : newFindings).push({ file, category });
  }
  return { known, newFindings };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).split('\0').filter(Boolean);
    const { known, newFindings } = auditTrackedPaths(files);
    console.log('Tracked path audit: ' + known.length + ' legacy exceptions; ' + newFindings.length + ' new findings.');
    for (const item of known) console.log('LEGACY [' + item.category + '] ' + item.file);
    for (const item of newFindings) console.error('BLOCK [' + item.category + '] ' + item.file);
    if (newFindings.length) process.exitCode = 1;
  } catch (error) {
    console.error('Unable to audit tracked paths:', error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
