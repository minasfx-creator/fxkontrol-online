/**
 * Lint gate with a ratchet.
 *
 * The codebase predates its lint rules, so `eslint .` still reports errors in
 * older files. This gate fails when a file has MORE lint errors than the
 * baseline allows (new files: zero), so nothing gets worse, and it tightens
 * the baseline as files are cleaned up (`--update` rewrites it; it never
 * raises a count).
 *
 *   node scripts/lint-ratchet.mjs           # check
 *   node scripts/lint-ratchet.mjs --update  # lower the baseline after cleanups
 */
import { ESLint } from 'eslint';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASELINE_FILE = 'scripts/lint-baseline.json';

/** Per-file error counts from ESLint results, keyed by repo-relative path. */
export function countErrors(results, root) {
  const counts = {};
  for (const r of results) {
    if (r.errorCount > 0) counts[path.relative(root, r.filePath).split(path.sep).join('/')] = r.errorCount;
  }
  return counts;
}

/** Files over their allowance, and the baseline lowered to what is now true. */
export function compare(baseline, current) {
  const regressions = [];
  for (const [file, n] of Object.entries(current)) {
    const allowed = baseline[file] ?? 0;
    if (n > allowed) regressions.push({ file, allowed, now: n });
  }
  const tightened = {};
  for (const [file, allowed] of Object.entries(baseline)) {
    const now = current[file] ?? 0;
    if (now > 0) tightened[file] = Math.min(allowed, now);
  }
  return { regressions, tightened };
}

async function main() {
  const root = process.cwd();
  const update = process.argv.includes('--update');
  const results = await new ESLint({ cwd: root }).lintFiles(['.']);
  const current = countErrors(results, root);
  const baseline = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) : null;
  if (!baseline) {
    fs.writeFileSync(BASELINE_FILE, JSON.stringify(sorted(current), null, 2) + '\n');
    console.log(`Baseline written: ${total(current)} errors in ${Object.keys(current).length} files.`);
    return;
  }
  const { regressions, tightened } = compare(baseline, current);
  if (regressions.length) {
    const formatter = await new ESLint({ cwd: root }).loadFormatter('stylish');
    const bad = new Set(regressions.map((r) => path.resolve(root, r.file)));
    console.log(await formatter.format(results.filter((r) => bad.has(r.filePath)).map((r) => ({ ...r, messages: r.messages.filter((m) => m.severity === 2) }))));
    for (const r of regressions) console.error(`✖ ${r.file}: ${r.now} lint errors (allowed ${r.allowed})`);
    console.error('\nFix the new lint errors above. The baseline only goes down.');
    process.exitCode = 1;
    return;
  }
  const gained = total(baseline) - total(tightened);
  if (update && gained > 0) {
    fs.writeFileSync(BASELINE_FILE, JSON.stringify(sorted(tightened), null, 2) + '\n');
    console.log(`Baseline lowered by ${gained} errors.`);
  }
  console.log(`Lint OK: ${total(current)} known errors in older files, none new.` + (gained > 0 && !update ? ` ${gained} fixed — run with --update to lock that in.` : ''));
}

const total = (m) => Object.values(m).reduce((a, b) => a + b, 0);
const sorted = (m) => Object.fromEntries(Object.entries(m).sort(([a], [b]) => a.localeCompare(b)));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err); process.exitCode = 1; });
}
