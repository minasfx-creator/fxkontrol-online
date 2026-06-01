/**
 * ─── FinaleLightingScriptImporter ──────────────────────────────────
 * Parses Finale 3D "script_luz" CSV format (WKL-BEAM02 / moving-head
 * lighting scripts) into `DMXCue[]` entries for the ShowPlan.
 *
 * Input columns:
 *   Row ID, Launch Time (ms), Delay (ms), Event, Module, Cue,
 *   Quantity, Product ID, DMX Channel, DMX Value, DMX Duration (ms),
 *   DMX Rate, Description, Comment, Priority, Position
 *
 * One CSV row = one channel assignment for one lighting event.
 * Multiple rows share the same (Launch Time + Event) to form an RGBW cue.
 *
 * Output: array of `DMXCue` — one entry per channel value > 0.
 */

import type { DMXCue, DMXCurve } from '../ShowPlan';

// ── Types ────────────────────────────────────────────────────────────

export interface LightingScriptCue {
  /** Milliseconds from show start */
  timeMs: number;
  /** Event sequence number (groups channels into one cue) */
  event: number;
  /** Product ID from the Finale script (e.g. "ANON1601") */
  productId: string;
  /** DMX channel (absolute) */
  channel: number;
  /** DMX value 0-255 */
  value: number;
  /** Flash duration in milliseconds */
  durationMs: number;
  /** Human-readable description (fixture + color) */
  description?: string;
  /** Position name (e.g. "P-01") */
  positionName?: string;
}

export interface LightingScriptImportResult {
  cues: DMXCue[];
  rawRows: LightingScriptCue[];
  errors: string[];
  /** Total events parsed */
  eventCount: number;
  /** Product IDs found (fixtures used) */
  fixtures: string[];
}

// ── CSV parser ────────────────────────────────────────────────────────

const COLUMN_MAP: Record<string, string> = {
  'row id': 'rowId',
  'launch time': 'launchTime',
  delay: 'delay',
  event: 'event',
  module: 'module',
  cue: 'cue',
  quantity: 'quantity',
  'product id': 'productId',
  'dmx channel': 'dmxChannel',
  'dmx value': 'dmxValue',
  'dmx duration': 'dmxDuration',
  'dmx rate': 'dmxRate',
  description: 'description',
  comment: 'comment',
  priority: 'priority',
  position: 'position',
};

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let field = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i++; } else inQuote = false;
      } else field += ch;
    } else if (ch === '"' && field === '') {
      inQuote = true;
    } else if (ch === ',') {
      cells.push(field); field = '';
    } else {
      field += ch;
    }
  }
  cells.push(field);
  return cells;
}

export function parseFinaleLightingScript(csvText: string): LightingScriptImportResult {
  const errors: string[] = [];
  const rawRows: LightingScriptCue[] = [];

  const lines = csvText.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return { cues: [], rawRows: [], errors: ['Empty file'], eventCount: 0, fixtures: [] };

  // Parse header
  const headers = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase());
  const colIdx: Record<string, number> = {};
  for (const [label, key] of Object.entries(COLUMN_MAP)) {
    const idx = headers.findIndex(h => h === label);
    if (idx >= 0) colIdx[key] = idx;
  }

  if (colIdx.launchTime === undefined || colIdx.dmxChannel === undefined) {
    errors.push('Missing required columns: "Launch Time" and "DMX Channel"');
    return { cues: [], rawRows: [], errors, eventCount: 0, fixtures: [] };
  }

  const get = (row: string[], key: string): string => {
    const idx = colIdx[key];
    return idx !== undefined ? (row[idx] ?? '').trim() : '';
  };

  const num = (row: string[], key: string, fallback = 0): number => {
    const v = Number(get(row, key));
    return Number.isFinite(v) ? v : fallback;
  };

  // Parse data rows
  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    if (!row.some(c => c.trim())) continue;

    const launchTime = num(row, 'launchTime');
    const channel = num(row, 'dmxChannel');
    const value = num(row, 'dmxValue');
    const durationMs = num(row, 'dmxDuration');
    const event = num(row, 'event');
    const productId = get(row, 'productId') || 'UNKNOWN';
    const description = get(row, 'description');
    const positionName = get(row, 'position');

    if (channel <= 0) { errors.push(`Row ${i}: invalid channel ${channel}`); continue; }
    if (launchTime < 0) { errors.push(`Row ${i}: negative launch time`); continue; }

    rawRows.push({ timeMs: launchTime, event, productId, channel, value, durationMs, description, positionName });
  }

  // Convert to DMXCue — emit one cue per channel assignment (value can be 0 = turn off)
  const seen = new Set<string>();
  const cues: DMXCue[] = [];
  const fixtureSet = new Set<string>();
  const eventSet = new Set<number>();

  for (let idx = 0; idx < rawRows.length; idx++) {
    const row = rawRows[idx];
    fixtureSet.add(row.productId);
    eventSet.add(row.event);

    // Flash cue: set channel to value at timeMs, then return to 0 after durationMs
    const timeS = row.timeMs / 1000;
    const durS = row.durationMs > 0 ? row.durationMs / 1000 : 0.25; // default 250ms flash

    const onId = `dmx-ls-${idx}-on`;
    const offId = `dmx-ls-${idx}-off`;

    if (!seen.has(onId)) {
      seen.add(onId);
      // ON cue: value at timeS with step (flash = instantaneous set)
      cues.push({
        id: onId,
        time: timeS,
        universe: 1,     // default universe — user can re-assign
        channel: row.channel,
        value: row.value,
        duration: 0,     // step (instant)
        curve: 'step' as DMXCurve,
        fixtureId: row.productId,
      });
    }

    if (row.value > 0 && !seen.has(offId)) {
      seen.add(offId);
      // OFF cue: value=0 at timeS+durS
      cues.push({
        id: offId,
        time: timeS + durS,
        universe: 1,
        channel: row.channel,
        value: 0,
        duration: 0.05,  // fast 50ms fade-out
        curve: 'ease-out' as DMXCurve,
        fixtureId: row.productId,
      });
    }
  }

  // Sort cues by time
  cues.sort((a, b) => a.time - b.time);

  return {
    cues,
    rawRows,
    errors,
    eventCount: eventSet.size,
    fixtures: [...fixtureSet],
  };
}
