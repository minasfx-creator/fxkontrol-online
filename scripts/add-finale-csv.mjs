#!/usr/bin/env node
/**
 * Parses "efeitos finale.csv" (semicolon-delimited, RFC 4180 quoting)
 * and merges it into the generated finaleLibrariesParts.json bundle
 * as the "finale" library (manufacturer: "Finale 3D").
 *
 * Run: node scripts/add-finale-csv.mjs
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CSV_PATH = 'C:/Users/marco/OneDrive/Desktop/MINAS PIROTÉCNICA/efeitos finale.csv';
const BUNDLE_PATH = join(ROOT, 'src/data/effectsLibraries/generated/finaleLibrariesParts.json');

// ── RFC 4180 CSV parser (semicolon delimiter) ─────────────────────
function parseCsv(text, delimiter = ';') {
  const rows = [];
  let row = [];
  let field = '';
  let inQuote = false;
  let i = 0;
  const n = text.length;

  while (i < n) {
    const ch = text[i];
    if (inQuote) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuote = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    // RFC 4180: quotes are only meaningful at the START of a field
    if (ch === '"' && field === '') { inQuote = true; i++; continue; }
    if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
    if (ch === '\r') { i++; continue; }
    if (ch === '\n') {
      row.push(field); field = '';
      rows.push(row); row = [];
      i++; continue;
    }
    field += ch; i++;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const NUMERIC_KEYS = new Set([
  'qoh','available','internalDelay','duration','height','numDevices',
  'stdPrice','lockoutDefault','numTubes','exNumber','ceNumber','unNumber',
  'stdCost','safetyDistance','fuseDelay','weight','neq',
]);

function coerce(key, val) {
  if (val === '' || val == null) return undefined;
  if (NUMERIC_KEYS.has(key)) {
    const n = Number(val);
    return Number.isFinite(n) ? (Number.isInteger(n) ? n : Math.round(n * 10000) / 10000) : undefined;
  }
  return val.trim() || undefined;
}

// ── Parse CSV ──────────────────────────────────────────────────────
const raw = readFileSync(CSV_PATH, 'latin1'); // Latin-1 / ISO-8859-1 (Brazilian Finale 3D export)
const rows = parseCsv(raw, ';');
if (!rows.length) { console.error('CSV is empty'); process.exit(1); }

const headers = rows[0].map(h => h.trim());
const dataRows = rows.slice(1).filter(r => r.some(c => c.trim()));

let skipped = 0;
const seen = new Set();
const parts = [];

for (const row of dataRows) {
  const obj = {};
  for (let i = 0; i < headers.length; i++) {
    const key = headers[i];
    const val = row[i] ?? '';
    const v = coerce(key, val);
    if (v !== undefined) obj[key] = v;
  }
  if (!obj.partNumber) { skipped++; continue; }
  const pn = String(obj.partNumber).trim();
  if (!pn) { skipped++; continue; }
  if (seen.has(pn)) {
    console.warn(`[finale-csv] Duplicate partNumber "${pn}" — skipping duplicate`);
    continue;
  }
  seen.add(pn);
  obj.partNumber = pn;
  if (!obj.manufacturer) obj.manufacturer = 'Finale 3D';
  obj.libraryId = 'finale';
  parts.push(obj);
}

console.log(`[finale-csv] Parsed ${parts.length} parts (skipped ${skipped} rows without partNumber)`);

// ── Load existing bundle and merge ────────────────────────────────
const bundle = JSON.parse(readFileSync(BUNDLE_PATH, 'utf8'));

// Remove any previously-added finale parts (idempotent re-run)
bundle.parts = bundle.parts.filter(p => p.libraryId !== 'finale');
delete bundle.summary['finale'];

// Add new parts
bundle.parts.push(...parts);
bundle.summary['finale'] = parts.length;
bundle.generatedAt = new Date().toISOString();

writeFileSync(BUNDLE_PATH, JSON.stringify(bundle, null, 0));

const total = bundle.parts.length;
const sumStr = Object.entries(bundle.summary).map(([k,v]) => `${k}:${v}`).join(', ');
console.log(`[finale-csv] Bundle updated: ${total} total parts (${sumStr})`);
console.log(`[finale-csv] → ${BUNDLE_PATH}`);
