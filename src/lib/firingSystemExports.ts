/**
 * ─── 30+ Professional Firing System Export Engines ───────────────────
 * Supports: Cobra, FireOne, Pyrodigital, Galaxis, Explo, FirePioneer,
 * PyroSure, Merlin, ActionBase, Piromato, Piroshow, Pyromac, fireTEK,
 * Pirotex, RFRemotech, PyroDigiT, PyroLEDA, RJ Equipamentos,
 * Show Director, Megafire, PyroNeo, MAGICFX, G-Flame
 */

import { type TimelineItem, type Position } from '@/types/projectTypes';
import { buildFiringCues, type FiringCueKind, type FiringScript } from '@/lib/firingCues';

/*
 * Time columns — what each script's time means.
 *
 * `fireTime` is the ignition (the cue's start on the timeline, when the 3D
 * simulation launches it); `effectTime = fireTime + prefire` is when the effect
 * appears. A column named for the event/effect and paired with a prefire
 * column (Cobra "EventTime"+"PreFireTime", FireOne "Time"+"PFT", Finale) gets
 * the effect time: the controller fires at time − prefire. A column named for
 * the firing itself (Galaxis "Zuendzeit", Piromato "Hora_Disparo", PyroSure
 * "FiringTime", UltraFire "Launch Time", flame "StartTime") gets the ignition
 * time. Every script therefore fires each cue at the same instant the
 * simulation does. Verify each controller in a dry run (test lamps / e-match
 * testers) before a live show.
 */
export type TimeColumn = 'effect' | 'fire';

interface SystemLayout {
  /** Outputs per module numbered automatically (cues without an address). */
  pinsPerModule: number;
  /** Highest output per module the hardware has — wired pins above it are errors. */
  maxModulePin?: number;
  maxModule?: number;
  kinds?: FiringCueKind[];
}

function script(items: TimelineItem[], positions: Position[], l: SystemLayout): FiringScript {
  return buildFiringCues(items, positions, {
    pinsPerSlat: l.pinsPerModule,
    maxModulePin: l.maxModulePin,
    maxModule: l.maxModule,
    kinds: l.kinds,
  });
}

/** One CSV/TSV field: quoted when it holds the separator, a quote or a line break. */
function field(v: string | number | undefined, sep: string): string {
  const s = v === undefined || v === null ? '' : String(v);
  if (sep === '\t') return s.replace(/[\t\r\n]+/g, ' ');
  if (s.includes(sep) || s.includes('"') || /[\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
function row(sep: string, values: (string | number | undefined)[]): string {
  return values.map(v => field(v, sep)).join(sep);
}
/** INI/plain value: one line, no separators that would split it. */
function plain(v: string): string {
  return v.replace(/[\r\n]+/g, ' ').trim();
}

function fmt(n: number, dec = 3) { return n.toFixed(dec); }
const ms = (s: number) => Math.round(s * 1000);
function timeToSMPTE(sec: number, fps = 30): string {
  const total = Math.max(0, Math.floor(sec * fps + 1e-6));
  const f = total % fps;
  const s = Math.floor(total / fps) % 60;
  const m = Math.floor(total / (fps * 60)) % 60;
  const h = Math.floor(total / (fps * 3600));
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}:${String(f).padStart(2,'0')}`;
}

// ─── Per-system layout ───────────────────────────────────────────────
// pinsPerModule numbers unaddressed cues; maxModulePin only where the
// hardware limit is known (Cobra 18R2: 18 cues per module; FireOne and ICET: 32).
const LAYOUTS = {
  cobra: { pinsPerModule: 18, maxModulePin: 18 },
  fireone: { pinsPerModule: 32, maxModulePin: 32 },
  pyrodigital: { pinsPerModule: 200 },
  galaxis: { pinsPerModule: 200 },
  explo: { pinsPerModule: 40 },
  firepioneer: { pinsPerModule: 30 },
  pyrosure: { pinsPerModule: 24 },
  merlin: { pinsPerModule: 16 },
  actionbase: { pinsPerModule: 48 },
  piromato: { pinsPerModule: 20 },
  piroshow: { pinsPerModule: 20 },
  pyromac: { pinsPerModule: 30 },
  firetek: { pinsPerModule: 100 },
  pirotex: { pinsPerModule: 20 },
  rfremotech: { pinsPerModule: 12 },
  pyrodigit: { pinsPerModule: 24 },
  pyroleda: { pinsPerModule: 16 },
  showdirector: { pinsPerModule: 100 },
  megafire: { pinsPerModule: 50 },
  pyroneo: { pinsPerModule: 20 },
  magicfx: { pinsPerModule: 8, kinds: ['flame'] },
  gflame: { pinsPerModule: 4, kinds: ['flame'] },
  generic: { pinsPerModule: 100 },
} satisfies Record<string, SystemLayout>;

const lines = (header: string, body: string[]) => [header, ...body].join('\n');

// ─── COBRA 18R2 ──────────────────────────────────────────────────────
export function exportCobra(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.cobra);
  return lines('CueNumber,ModuleAddress,PinNumber,EventTime,PreFireTime,Description,Position',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, fmt(c.effectTime), fmt(c.prefire), c.effectName, c.posName])));
}

// ─── FIREONE ─────────────────────────────────────────────────────────
export function exportFireOne(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.fireone);
  return lines('Seq,Module,Pin,Time(ms),PFT(ms),Effect,Caliber,Position,X,Y,Z',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, ms(c.effectTime), ms(c.prefire), c.effectName, c.caliberLabel, c.posName, c.x, c.y, c.z])));
}

// ─── FIREONE ULTRAFIRE ───────────────────────────────────────────────
// "Launch Time" is the ignition.
export function exportFireOneUltraFire(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.fireone);
  return lines('Row ID,Launch Time(ms),SMPTE,Module,Slat,Cue,Duration(ms),Effect,Caliber,Position,Angle,X,Y,Z,Heading,DMX Channel,DMX Value,Chain Ref',
    cues.map(c => row(',', [c.seq, ms(c.fireTime), timeToSMPTE(c.fireTime), c.module, 1, c.modulePin, ms(c.duration), c.effectName, c.caliberLabel, c.posName, c.angle, c.x, c.y, c.z, c.heading, '', '', c.chainRef ?? ''])));
}

// ─── PYRODIGITAL ─────────────────────────────────────────────────────
export function exportPyrodigital(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.pyrodigital);
  return lines('Cue,Field Module,Pin,SMPTE Time,Delay(ms),Effect,Caliber,Height,Position',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, timeToSMPTE(c.effectTime), ms(c.prefire), c.effectName, c.caliberLabel, c.y, c.posName])));
}

// ─── GALAXIS ─────────────────────────────────────────────────────────
// "Zuendzeit" = ignition time.
export function exportGalaxis(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.galaxis);
  return lines('Nr;Modul;Kanal;Zuendzeit;Vorgluezeit;Effekt;Kaliber;Position;X;Y;Z;Neigung;Richtung',
    cues.map(c => row(';', [c.seq, c.module, c.modulePin, fmt(c.fireTime), fmt(c.prefire), c.effectName, c.caliberLabel, c.posName, c.x, c.y, c.z, c.pitch, c.heading])));
}

// ─── EXPLO ───────────────────────────────────────────────────────────
export function exportExplo(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.explo);
  const out = ['[EXPLO Script]', `ShowName=${new Date().toISOString().slice(0, 10)}`, `TotalCues=${cues.length}`, ''];
  cues.forEach(c => out.push(`[Cue${c.seq}]`, `Module=${c.module}`, `Channel=${c.modulePin}`, `Time=${fmt(c.effectTime)}`, `PreFire=${fmt(c.prefire)}`, `Effect=${plain(c.effectName)}`, `Position=${plain(c.posName)}`, ''));
  return out.join('\n');
}

// ─── FIREPIONEER ─────────────────────────────────────────────────────
export function exportFirePioneer(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.firepioneer);
  return lines('Index,Unit,Output,FireTime,Delay,ItemName,Angle,Position',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, fmt(c.fireTime), fmt(c.prefire), c.effectName, c.angle, c.posName])));
}

// ─── PYROSURE ────────────────────────────────────────────────────────
export function exportPyroSure(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.pyrosure);
  return lines('Sequence,Transmitter,Channel,FiringTime(s),PreFireTime(s),Description,CaliberSize,FiringPoint',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, fmt(c.fireTime), fmt(c.prefire), c.effectName, c.caliberLabel, c.posName])));
}

// ─── MERLIN ──────────────────────────────────────────────────────────
export function exportMerlin(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.merlin);
  return lines('CueNo,BoxNo,ChannelNo,FireTime,PreFireDelay,EffectDescription,Position',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, fmt(c.fireTime), fmt(c.prefire), c.effectName, c.posName])));
}

// ─── ACTIONBASE ──────────────────────────────────────────────────────
export function exportActionBase(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.actionbase);
  return JSON.stringify({ system: 'ActionBase', version: '1.0', cues: cues.map(c => ({ seq: c.seq, unit: c.module, output: c.modulePin, time: c.effectTime, fire_time: c.fireTime, pft: c.prefire, effect: c.effectName, cal: c.caliberLabel, pos: c.posName, xyz: [c.x, c.y, c.z] })) }, null, 2);
}

// ─── PIROMATO ────────────────────────────────────────────────────────
export function exportPiromato(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.piromato);
  return lines('Numero,Modulo,Canal,Hora_Disparo,Retardo,Efecto,Calibre,Posicion',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, fmt(c.fireTime), fmt(c.prefire), c.effectName, c.caliberLabel, c.posName])));
}

// ─── PIROSHOW ────────────────────────────────────────────────────────
export function exportPiroshow(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.piroshow);
  return lines('SEQ;MOD;CH;TIEMPO;PFT;EFECTO;POS;ANG',
    cues.map(c => row(';', [c.seq, c.module, c.modulePin, fmt(c.effectTime), fmt(c.prefire), c.effectName, c.posName, c.angle])));
}

// ─── PYROMAC ─────────────────────────────────────────────────────────
export function exportPyromac(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.pyromac);
  return lines('NR,MODUL,AUSGANG,ZEIT,VORZUEND,EFFEKT,KALIBER,POS',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, fmt(c.effectTime), fmt(c.prefire), c.effectName, c.caliberLabel, c.posName])));
}

// ─── FIRETEK ─────────────────────────────────────────────────────────
export function exportFireTEK(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.firetek);
  return lines('Cue,Module,Slat,Pin,EventTime(s),PreFireTime(s),EffectName,Caliber,Duration(s),Position,X,Y,Z,Heading,Pitch,Angle',
    cues.map(c => row(',', [c.seq, c.module, c.slat, c.pin, c.effectTime, c.prefire, c.effectName, c.caliberLabel, c.duration, c.posName, c.x, c.y, c.z, c.heading, c.pitch, c.angle])));
}

// ─── PIROTEX ─────────────────────────────────────────────────────────
export function exportPirotex(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.pirotex);
  return lines('#PIROTEX SCRIPT v2.0',
    cues.map(c => row('\t', [c.seq, c.module, c.modulePin, fmt(c.effectTime), fmt(c.prefire), c.effectName, c.posName])));
}

// ─── RFREMOTECH ──────────────────────────────────────────────────────
export function exportRFRemotech(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.rfremotech);
  return cues.map(c => row(',', [c.seq, c.module, c.modulePin, Math.round(c.effectTime * 100), Math.round(c.prefire * 100), c.effectName])).join('\n');
}

// ─── PYRODIGIT ───────────────────────────────────────────────────────
export function exportPyroDigiT(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.pyrodigit);
  return lines('NR;MODULE;PIN;TIME;PFT;EFFECT;CAL;POS',
    cues.map(c => row(';', [c.seq, c.module, c.modulePin, fmt(c.effectTime), fmt(c.prefire), c.effectName, c.caliberLabel, c.posName])));
}

// ─── PYROLEDA ────────────────────────────────────────────────────────
export function exportPyroLEDA(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.pyroleda);
  return lines('Sequence,Controller,Output,Time(ms),PFT(ms),Description,Position',
    cues.map(c => row(',', [c.seq, c.module, c.modulePin, ms(c.effectTime), ms(c.prefire), c.effectName, c.posName])));
}

// ─── RJ EQUIPAMENTOS / ICET (spec real do Timecode V1.5) ────────────
// Implementação canônica em ./rjIcetScript.ts — esta função delega.
import { buildIcetScript } from './rjIcetScript';
export function exportRJEquipamentos(items: TimelineItem[], positions: Position[]): string {
  return buildIcetScript(items, positions).csv;
}

// ─── SHOW DIRECTOR ───────────────────────────────────────────────────
export function exportShowDirector(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.showdirector);
  return JSON.stringify({
    format: 'ShowDirector', version: '3.0',
    events: cues.map(c => ({ id: c.seq, controller: c.module, channel: c.modulePin, time_ms: ms(c.effectTime), fire_time_ms: ms(c.fireTime), pft_ms: ms(c.prefire), name: c.effectName, caliber: c.caliberLabel, position: c.posName, coords: { x: c.x, y: c.y, z: c.z } })),
  }, null, 2);
}

// ─── MEGAFIRE ────────────────────────────────────────────────────────
export function exportMegafire(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.megafire);
  return lines('CUE;MODULE;OUTPUT;TIME;PFT;EFFECT;SIZE;POSITION;HEIGHT;ANGLE',
    cues.map(c => row(';', [c.seq, c.module, c.modulePin, fmt(c.effectTime), fmt(c.prefire), c.effectName, c.caliberLabel, c.posName, c.y, c.angle])));
}

// ─── PYRONEO ─────────────────────────────────────────────────────────
export function exportPyroNeo(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.pyroneo);
  const out = ['#PYRONEO SCRIPT FILE', `#CUES=${cues.length}`, '#FORMAT=CUE,MOD,PIN,TIME,PFT,EFFECT,POS', ''];
  cues.forEach(c => out.push(row(',', [c.seq, c.module, c.modulePin, fmt(c.effectTime), fmt(c.prefire), c.effectName, c.posName])));
  return out.join('\n');
}

// ─── MAGICFX FLAMANIAC (flame units) ─────────────────────────────────
export function exportMagicFX(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.magicfx);
  return JSON.stringify({
    system: 'MAGICFX_Flamaniac', version: '2.0',
    cues: cues.map(c => ({ id: c.seq, unit: c.module, output: c.modulePin, trigger_time: c.fireTime, duration: c.duration, effect: c.effectName, position: c.posName })),
  }, null, 2);
}

// ─── G-FLAME (GALAXIS flame units) ───────────────────────────────────
export function exportGFlame(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.gflame);
  return lines('Nr;FlameUnit;Channel;StartTime;Duration;FlameName;Position;Intensity',
    cues.map(c => row(';', [c.seq, c.module, c.modulePin, fmt(c.fireTime), fmt(c.duration), c.effectName, c.posName, 100])));
}

// ─── GENERIC FINALE CSV ──────────────────────────────────────────────
// Finale convention: EventTime = effect time, fired at EventTime − PreFireTime.
export function exportFinaleGenericCSV(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.generic);
  return lines('Cue,Module,Slat,Pin,EventTime,PreFireTime,Effect,Caliber,Duration,Position,X,Y,Z,Heading,Pitch,Angle,ChainRef',
    cues.map(c => row(',', [c.seq, c.module, c.slat, c.pin, c.effectTime, c.prefire, c.effectName, c.caliberLabel, c.duration, c.posName, c.x, c.y, c.z, c.heading, c.pitch, c.angle, c.chainRef ?? ''])));
}

// ─── GENERIC EXCEL (TSV) — conferência humana: ignição e efeito ─────
export function exportExcel(items: TimelineItem[], positions: Position[]): string {
  const { cues } = script(items, positions, LAYOUTS.generic);
  return lines('Cue\tModule\tSlat\tPin\tFireTime\tEventTime\tPreFireTime\tEffect\tCaliber\tDuration\tPosition\tWired\tX\tY\tZ\tHeading\tPitch\tAngle',
    cues.map(c => row('\t', [c.seq, c.module, c.slat, c.pin, c.fireTime, c.effectTime, c.prefire, c.effectName, c.caliberLabel, c.duration, c.posName, c.wired ? 'yes' : 'auto', c.x, c.y, c.z, c.heading, c.pitch, c.angle])));
}

/** Validation of the show for one system (same rows its export writes). */
export function validateForSystem(sys: FiringSystem, items: TimelineItem[], positions: Position[]): FiringScript {
  if (sys.id === 'rjequipamentos') {
    const r = buildIcetScript(items, positions);
    // ICET adds its own format limits (modules 1–99, 32 channels, 9999 cues).
    const extra = r.errors.filter(e => !r.issues.some(i => i.message === e));
    return {
      ...buildFiringCues(items, positions, { pinsPerSlat: 32, maxModulePin: 32 }),
      issues: [...r.issues, ...extra.map(message => ({ level: 'error' as const, message }))],
      errors: r.errors.length,
      warnings: r.issues.filter(i => i.level === 'warning').length,
    };
  }
  return script(items, positions, LAYOUTS[sys.layout]);
}

// ─── Master Export Registry ──────────────────────────────────────────
export interface FiringSystem {
  id: string;
  name: string;
  country: string;
  format: string;
  pinsPerSlat: number;
  exportFn: (items: TimelineItem[], positions: Position[]) => string;
  fileExt: string;
  mimeType: string;
  /** What the main time column means (see the note at the top). */
  timeColumn: TimeColumn;
  layout: keyof typeof LAYOUTS;
  /** Marca sistemas que suportam envio direto ao equipamento (USB serial). */
  directSend?: boolean;
  /** Identificador do bridge de envio direto (UI dispatch). */
  directSender?: 'icet';
}

export const FIRING_SYSTEMS: FiringSystem[] = [
  { id: 'cobra', name: 'Cobra 18R2', country: '🇺🇸', format: 'CSV', pinsPerSlat: 18, exportFn: exportCobra, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'cobra' },
  { id: 'fireone', name: 'FireOne', country: '🇺🇸', format: 'CSV', pinsPerSlat: 32, exportFn: exportFireOne, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'fireone' },
  { id: 'fireone-ultrafire', name: 'FireOne UltraFire', country: '🇺🇸', format: 'UltraFire CSV', pinsPerSlat: 32, exportFn: exportFireOneUltraFire, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'fireone' },
  { id: 'pyrodigital', name: 'Pyrodigital', country: '🇺🇸', format: 'CSV/SMPTE', pinsPerSlat: 200, exportFn: exportPyrodigital, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'pyrodigital' },
  { id: 'galaxis', name: 'Galaxis', country: '🇩🇪', format: 'CSV (;)', pinsPerSlat: 200, exportFn: exportGalaxis, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'galaxis' },
  { id: 'explo', name: 'Explo', country: '🇩🇪', format: 'INI', pinsPerSlat: 40, exportFn: exportExplo, fileExt: 'ini', mimeType: 'text/plain', timeColumn: 'effect', layout: 'explo' },
  { id: 'firepioneer', name: 'FirePioneer', country: '🇨🇳', format: 'CSV', pinsPerSlat: 30, exportFn: exportFirePioneer, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'firepioneer' },
  { id: 'pyrosure', name: 'PyroSure', country: '🇬🇧', format: 'CSV', pinsPerSlat: 24, exportFn: exportPyroSure, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'pyrosure' },
  { id: 'merlin', name: 'Merlin', country: '🇬🇧', format: 'CSV', pinsPerSlat: 16, exportFn: exportMerlin, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'merlin' },
  { id: 'actionbase', name: 'ActionBase', country: '🇺🇸', format: 'JSON', pinsPerSlat: 48, exportFn: exportActionBase, fileExt: 'json', mimeType: 'application/json', timeColumn: 'effect', layout: 'actionbase' },
  { id: 'piromato', name: 'Piromato', country: '🇪🇸', format: 'CSV', pinsPerSlat: 20, exportFn: exportPiromato, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'piromato' },
  { id: 'piroshow', name: 'Piroshow', country: '🇪🇸', format: 'CSV (;)', pinsPerSlat: 20, exportFn: exportPiroshow, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'piroshow' },
  { id: 'pyromac', name: 'Pyromac', country: '🇩🇪', format: 'CSV', pinsPerSlat: 30, exportFn: exportPyromac, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'pyromac' },
  { id: 'firetek', name: 'fireTEK', country: '🇺🇸', format: 'CSV', pinsPerSlat: 100, exportFn: exportFireTEK, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'firetek' },
  { id: 'pirotex', name: 'Pirotex', country: '🇪🇸', format: 'TSV', pinsPerSlat: 20, exportFn: exportPirotex, fileExt: 'txt', mimeType: 'text/plain', timeColumn: 'effect', layout: 'pirotex' },
  { id: 'rfremotech', name: 'RFRemotech', country: '🇨🇳', format: 'CSV', pinsPerSlat: 12, exportFn: exportRFRemotech, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'rfremotech' },
  { id: 'pyrodigit', name: 'PyroDigiT', country: '🇮🇹', format: 'CSV (;)', pinsPerSlat: 24, exportFn: exportPyroDigiT, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'pyrodigit' },
  { id: 'pyroleda', name: 'PyroLEDA', country: '🇩🇪', format: 'CSV', pinsPerSlat: 16, exportFn: exportPyroLEDA, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'pyroleda' },
  { id: 'rjequipamentos', name: 'RJ Equipamentos (ICET)', country: '🇧🇷', format: 'CSV (HH:MM:SS:FF)', pinsPerSlat: 32, exportFn: exportRJEquipamentos, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'fireone', directSend: true, directSender: 'icet' },
  { id: 'showdirector', name: 'Show Director', country: '🇺🇸', format: 'JSON', pinsPerSlat: 100, exportFn: exportShowDirector, fileExt: 'json', mimeType: 'application/json', timeColumn: 'effect', layout: 'showdirector' },
  { id: 'megafire', name: 'Megafire', country: '🇮🇹', format: 'CSV (;)', pinsPerSlat: 50, exportFn: exportMegafire, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'megafire' },
  { id: 'pyroneo', name: 'PyroNeo', country: '🇫🇷', format: 'Custom', pinsPerSlat: 20, exportFn: exportPyroNeo, fileExt: 'pns', mimeType: 'text/plain', timeColumn: 'effect', layout: 'pyroneo' },
  { id: 'magicfx', name: 'MAGICFX Flamaniac', country: '🇳🇱', format: 'JSON', pinsPerSlat: 8, exportFn: exportMagicFX, fileExt: 'json', mimeType: 'application/json', timeColumn: 'fire', layout: 'magicfx' },
  { id: 'gflame', name: 'G-Flame (Galaxis)', country: '🇩🇪', format: 'CSV (;)', pinsPerSlat: 4, exportFn: exportGFlame, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'fire', layout: 'gflame' },
  { id: 'finale_csv', name: 'Finale Generic CSV', country: '🌐', format: 'CSV', pinsPerSlat: 100, exportFn: exportFinaleGenericCSV, fileExt: 'csv', mimeType: 'text/csv', timeColumn: 'effect', layout: 'generic' },
  { id: 'excel', name: 'Excel (TSV)', country: '🌐', format: 'TSV', pinsPerSlat: 100, exportFn: exportExcel, fileExt: 'xls', mimeType: 'application/vnd.ms-excel', timeColumn: 'fire', layout: 'generic' },
];
