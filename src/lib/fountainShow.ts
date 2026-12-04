/**
 * fountainShow — fountain rigs and choreography patterns.
 *
 * The rig and the patterns are the ones designed for Réveillon Pampulha 2027
 * (Geiser fountain + pyro barges P1–P5): 18 nozzles in a line, V units fixed
 * vertical and X units tilting in crossing pairs, plus a 25 m central jet.
 * Patterns follow the "Fonte (cues)" sheet so a show can be rebuilt in a few
 * clicks and tuned against the real pump latency measured at rehearsal.
 */
import type { FountainCueParams, Position, TimelineItem } from '@/types/projectTypes';
import { fountainEffectId, type FountainColorKey, type FountainKind } from '@/data/fountainEffects';
import { DEFAULT_PUMP_RAMP_S, isInSprayZone, sprayZone } from './fountainPhysics';

// ── Rig ────────────────────────────────────────────────────────────────

interface NozzleSpec { id: string; kind: 'v' | 'x' | 'central'; side: 'L' | 'R' | 'C'; unit: number; x: number; maxHeight: number }

/** Geiser rig at Lagoa da Pampulha (Patch tab): x in metres from the centre of the line. */
export const PAMPULHA_GEISER_RIG: readonly NozzleSpec[] = [
  { id: 'F01', kind: 'v', side: 'L', unit: 1, x: -51.7, maxHeight: 12 },
  { id: 'F02', kind: 'x', side: 'L', unit: 2, x: -47.0, maxHeight: 12 },
  { id: 'F03', kind: 'x', side: 'L', unit: 2, x: -45.8, maxHeight: 12 },
  { id: 'F04', kind: 'v', side: 'L', unit: 3, x: -36.2, maxHeight: 12 },
  { id: 'F05', kind: 'x', side: 'L', unit: 4, x: -31.2, maxHeight: 12 },
  { id: 'F06', kind: 'x', side: 'L', unit: 4, x: -29.9, maxHeight: 12 },
  { id: 'F07', kind: 'v', side: 'L', unit: 5, x: -25.0, maxHeight: 12 },
  { id: 'F08', kind: 'x', side: 'L', unit: 6, x: -11.7, maxHeight: 12 },
  { id: 'F09', kind: 'x', side: 'L', unit: 6, x: -10.4, maxHeight: 12 },
  { id: 'F10', kind: 'v', side: 'R', unit: 1, x: 51.7, maxHeight: 12 },
  { id: 'F11', kind: 'x', side: 'R', unit: 2, x: 45.8, maxHeight: 12 },
  { id: 'F12', kind: 'x', side: 'R', unit: 2, x: 47.0, maxHeight: 12 },
  { id: 'F13', kind: 'v', side: 'R', unit: 3, x: 36.2, maxHeight: 12 },
  { id: 'F14', kind: 'x', side: 'R', unit: 4, x: 29.9, maxHeight: 12 },
  { id: 'F15', kind: 'x', side: 'R', unit: 4, x: 31.2, maxHeight: 12 },
  { id: 'F16', kind: 'v', side: 'R', unit: 5, x: 25.0, maxHeight: 12 },
  { id: 'F17', kind: 'x', side: 'R', unit: 6, x: 10.4, maxHeight: 12 },
  { id: 'F18', kind: 'x', side: 'R', unit: 6, x: 11.7, maxHeight: 12 },
  { id: 'C', kind: 'central', side: 'C', unit: 7, x: 0, maxHeight: 25 },
];

/** Default crossing angle of each X pair ("8° em X, cruzando"). */
export const X_CROSS_DEG = 8;
const NOZZLE_COLOR = '#4FC3F7';
const KIND_LABEL = { v: 'V', x: 'X', central: 'Central' } as const;

/** Lean that makes a nozzle of an X pair cross towards its partner (+ = towards +x). */
function crossingSign(spec: Pick<NozzleSpec, 'id' | 'side' | 'unit' | 'x' | 'kind'>, rig: readonly NozzleSpec[]): number {
  const partner = rig.find(o => o.kind === 'x' && o.side === spec.side && o.unit === spec.unit && o.id !== spec.id);
  if (!partner) return 0;
  return partner.x > spec.x ? 1 : -1;
}

export interface RigPlacement {
  /** Where the centre of the line goes. */
  origin?: { x: number; z: number };
  /** Water level (m). */
  y?: number;
  /** Compass heading of the line (0 = along +x). */
  headingDeg?: number;
}

/** Positions for the Pampulha rig, ready for `addPosition`. */
export function pampulhaRigPositions({ origin = { x: 0, z: 0 }, y = 0, headingDeg = 0 }: RigPlacement = {}): Position[] {
  const h = (headingDeg * Math.PI) / 180;
  const ux = Math.cos(h);
  const uz = Math.sin(h);
  return PAMPULHA_GEISER_RIG.map(spec => {
    const lean = spec.kind === 'x' ? crossingSign(spec, PAMPULHA_GEISER_RIG) * X_CROSS_DEG : 0;
    return {
      id: `fonte-${spec.id}`,
      name: spec.kind === 'central' ? 'Central' : `${spec.id} · ${KIND_LABEL[spec.kind]}${spec.side === 'L' ? ' esq' : ' dir'} ${spec.unit}`,
      type: 'fountain' as const,
      x: Math.round((origin.x + spec.x * ux) * 100) / 100,
      y,
      z: Math.round((origin.z + spec.x * uz) * 100) / 100,
      heading: headingDeg,
      pitch: 90 - lean,
      roll: 0,
      color: NOZZLE_COLOR,
      section: 'Fonte Geiser',
      fountain: { kind: spec.kind, maxHeight: spec.maxHeight, unit: spec.unit, side: spec.side },
    };
  });
}

// ── Patterns ───────────────────────────────────────────────────────────

export type FountainPatternId =
  | 'cheio' | 'cortina' | 'escada' | 'zonas' | 'onda' | 'arcos' | 'trelica'
  | 'ampulheta' | 'inclinam' | 'bandeira' | 'igrejinha';

export const FOUNTAIN_PATTERNS: { id: FountainPatternId; label: string; hint: string; icon: string }[] = [
  { id: 'cheio', label: 'Cheio 100%', hint: 'Tudo no máximo, central 25 m', icon: '💥' },
  { id: 'cortina', label: 'Cortina', hint: 'Linha toda alta, V a 80%', icon: '🌊' },
  { id: 'escada', label: 'Escada', hint: 'Sobem das pontas para o centro, 0,45 s por unidade', icon: '🪜' },
  { id: 'zonas', label: 'Zonas', hint: 'Esq → centro → dir → todos', icon: '🔀' },
  { id: 'onda', label: 'Onda', hint: 'Onda percorrendo a linha', icon: '〰️' },
  { id: 'arcos', label: 'Arcos', hint: 'X abertos −24° para fora + central', icon: '🌈' },
  { id: 'trelica', label: 'Treliça', hint: 'X cruzados −30° para os vizinhos, V baixos', icon: '✖️' },
  { id: 'ampulheta', label: 'Ampulheta', hint: 'X balançam 8° ± 5° (3,4 s), V a 35%', icon: '⏳' },
  { id: 'inclinam', label: 'Inclinação', hint: 'Todos os X inclinam juntos ±12° (9 s)', icon: '↔️' },
  { id: 'bandeira', label: 'Bandeira de Minas', hint: 'V brancos 7 m, X vermelhos, central vermelho 20 m', icon: '🔺' },
  { id: 'igrejinha', label: 'Arcos da Igrejinha', hint: 'X a −30° para fora, arcos respirando, torre à esquerda', icon: '⛪' },
];

export interface FountainPatternOptions {
  pattern: FountainPatternId;
  startTime: number;
  /** Pattern length (s). */
  duration: number;
  color: FountainColorKey;
  /** Start each cue early by the pump latency so the water is up on the beat. */
  compensateLatency?: boolean;
  pumpRampS?: number;
  /** Zone switch length for "Zonas" (s); default 2 s. */
  blockS?: number;
}

interface Nozzle { pos: Position; info: NonNullable<Position['fountain']> }

/** Fountain nozzles of a project, outermost first on each side. */
export function fountainNozzles(positions: readonly Position[]): Nozzle[] {
  return positions
    .filter((p): p is Position & { fountain: NonNullable<Position['fountain']> } => p.type === 'fountain' && !!p.fountain)
    .map(pos => ({ pos, info: pos.fountain }));
}

const EFFECT_HEIGHT: Record<FountainKind, number> = { v: 12, x: 12, central: 25, fan: 10, curtain: 8 };

function lineCoord(n: Nozzle, center: { x: number; z: number }): number {
  const h = ((n.pos.heading || 0) * Math.PI) / 180;
  return (n.pos.x - center.x) * Math.cos(h) + (n.pos.z - center.z) * Math.sin(h);
}

/**
 * Direction (+1 / −1) an X nozzle crosses towards: its pair partner in a
 * preset rig, otherwise the nearest other X nozzle along the line (nozzles
 * added one by one have no unit numbers).
 */
function crossLean(n: Nozzle, all: Nozzle[], center: { x: number; z: number }): number {
  const me = lineCoord(n, center);
  const xs = all.filter(o => o !== n && o.info.kind === 'x');
  const partner = n.info.unit !== undefined
    ? xs.find(o => o.info.side === n.info.side && o.info.unit === n.info.unit)
    : xs.reduce<Nozzle | undefined>((best, o) => (!best || Math.abs(lineCoord(o, center) - me) < Math.abs(lineCoord(best, center) - me) ? o : best), undefined);
  if (!partner) return 0;
  return lineCoord(partner, center) > me ? 1 : -1;
}

/**
 * Side and unit of a nozzle, derived from where it stands when it was added
 * by hand: side from the centre of the line, unit counted from the outermost
 * nozzle on that side (1 = outermost), like the Geiser rig numbering.
 */
function withLayout(nozzles: Nozzle[], center: { x: number; z: number }): Nozzle[] {
  if (nozzles.every(n => n.info.unit !== undefined && n.info.side !== undefined)) return nozzles;
  const sideOf = (n: Nozzle): 'L' | 'R' | 'C' => {
    if (n.info.kind === 'central') return 'C';
    const c = lineCoord(n, center);
    return Math.abs(c) < 0.5 ? 'C' : c < 0 ? 'L' : 'R';
  };
  const unitOf = new Map<Nozzle, number>();
  for (const side of ['L', 'R'] as const) {
    const onSide = nozzles.filter(n => sideOf(n) === side);
    // distinct distances from the centre, outermost first; pairs within 2 m share a unit
    const ds = onSide.map(n => Math.abs(lineCoord(n, center))).sort((a, b) => b - a);
    const groups: number[] = [];
    for (const d of ds) if (!groups.length || groups[groups.length - 1] - d > 2) groups.push(d);
    for (const n of onSide) {
      const d = Math.abs(lineCoord(n, center));
      unitOf.set(n, groups.findIndex(g => g - d <= 2 && g - d >= -1e-6) + 1);
    }
  }
  return nozzles.map(n => ({
    ...n,
    info: { ...n.info, side: n.info.side ?? sideOf(n), unit: n.info.unit ?? unitOf.get(n) ?? 1 },
  }));
}

/**
 * Build the cues of a pattern. Returns new timeline items (not yet added);
 * nozzles a pattern leaves dark get no cue.
 */
export function generateFountainPattern(positions: readonly Position[], opts: FountainPatternOptions): TimelineItem[] {
  const raw = fountainNozzles(positions);
  if (raw.length === 0) return [];
  const center = raw.find(n => n.info.kind === 'central')?.pos
    ?? { x: raw.reduce((s, n) => s + n.pos.x, 0) / raw.length, z: raw.reduce((s, n) => s + n.pos.z, 0) / raw.length };
  const nozzles = withLayout(raw, center);
  const coords = nozzles.map(n => lineCoord(n, center));
  const minC = Math.min(...coords);
  const width = Math.max(1, Math.max(...coords) - minC);
  const maxUnit = Math.max(1, ...nozzles.filter(n => n.info.kind !== 'central').map(n => n.info.unit ?? 1));
  const lead = opts.compensateLatency ? Math.max(0, opts.pumpRampS ?? DEFAULT_PUMP_RAMP_S) : 0;
  const dur = Math.max(0.5, opts.duration);
  const items: TimelineItem[] = [];
  let seq = 0;
  const stamp = Date.now().toString(36);

  const cue = (
    n: Nozzle, at: number, length: number, fraction: number,
    params: Omit<FountainCueParams, 'heightScale'> = {}, color: FountainColorKey = opts.color,
  ) => {
    if (fraction <= 0 || length <= 0) return;
    const kind: FountainKind = n.info.kind;
    const target = Math.min(1, fraction) * n.info.maxHeight;
    items.push({
      id: `tl-fonte-${stamp}-${seq++}`,
      effectId: fountainEffectId(kind, color),
      positionId: n.pos.id,
      positionName: n.pos.name,
      startTime: Math.max(0, opts.startTime + at - lead),
      durationOverride: Math.round(length * 100) / 100,
      trackIndex: 0,
      position: { x: n.pos.x, y: n.pos.y, z: n.pos.z },
      section: 'Fonte',
      notes: FOUNTAIN_PATTERNS.find(p => p.id === opts.pattern)?.label,
      fountain: { heightScale: Math.round((target / EFFECT_HEIGHT[kind]) * 1000) / 1000, ...params },
    });
  };
  const outward = (n: Nozzle) => (lineCoord(n, center) < 0 ? -1 : 1);

  for (const n of nozzles) {
    const k = n.info.kind;
    const rest = 90 - n.pos.pitch;
    const cross = k === 'x' ? (Math.abs(rest) > 0.5 ? rest : crossLean(n, nozzles, center) * X_CROSS_DEG) : 0;
    const unit = n.info.unit ?? 1;
    switch (opts.pattern) {
      case 'cheio':
        cue(n, 0, dur, 1, k === 'x' ? { leanDeg: cross } : {});
        break;
      case 'cortina':
        if (k !== 'central') cue(n, 0, dur, k === 'v' ? 0.8 : 1, k === 'x' ? { leanDeg: cross } : {});
        break;
      case 'escada': {
        const step = 0.45;
        const at = k === 'central' ? maxUnit * step : (unit - 1) * step;
        cue(n, at, dur - at, k === 'v' ? 1 : k === 'x' ? 0.25 : 0.56, k === 'x' ? { leanDeg: cross } : {});
        break;
      }
      case 'zonas': {
        const block = Math.max(0.5, opts.blockS ?? 2);
        const innermost = unit >= maxUnit;
        const zone = k === 'central' || innermost ? 1 : n.info.side === 'L' ? 0 : 2;
        const leanP = k === 'x' ? { leanDeg: cross } : {};
        // left → centre → right, then everybody until the end
        if (zone * block < dur) cue(n, zone * block, Math.min(block, dur - zone * block), 1, leanP);
        if (3 * block < dur) cue(n, 3 * block, dur - 3 * block, 1, leanP);
        break;
      }
      case 'onda': {
        const period = 3;
        const travel = 2;
        const offset = ((lineCoord(n, center) - minC) / width) * travel;
        for (let t = offset; t < dur; t += period) cue(n, t, Math.min(period * 0.55, dur - t), k === 'central' ? 0.5 : 0.7, k === 'x' ? { leanDeg: cross } : {});
        break;
      }
      case 'arcos':
        if (k === 'x') cue(n, 0, dur, 0.85, { leanDeg: outward(n) * 24 });
        if (k === 'central') cue(n, 0, dur, 0.78);
        break;
      case 'trelica':
        // each X leans away from its partner, towards the neighbouring unit
        if (k === 'x') cue(n, 0, dur, 1, { leanDeg: -crossLean(n, nozzles, center) * 30 });
        if (k === 'v') cue(n, 0, dur, 0.58);
        break;
      case 'ampulheta':
        if (k === 'x') cue(n, 0, dur, 1, { leanDeg: cross, swingDeg: crossLean(n, nozzles, center) * 5, swingPeriod: 3.4 });
        if (k === 'v') cue(n, 0, dur, 0.35);
        break;
      case 'inclinam':
        if (k === 'x') cue(n, 0, dur, 0.95, { leanDeg: 0, swingDeg: 12, swingPeriod: 9 });
        if (k === 'v') cue(n, 0, dur, 0.75);
        break;
      case 'bandeira':
        if (k === 'v') cue(n, 0, dur, 7 / n.info.maxHeight, {}, 'branco');
        if (k === 'x') cue(n, 0, dur, (unit <= 2 ? 10 : 8.5) / n.info.maxHeight, { leanDeg: crossLean(n, nozzles, center) * 6 }, 'vermelho');
        if (k === 'central') cue(n, 0, dur, 20 / n.info.maxHeight, {}, 'vermelho');
        break;
      case 'igrejinha': {
        // arcs open outwards and "breathe" slowly; they appear left → right in 3.2 s
        const at = ((lineCoord(n, center) - minC) / width) * 3.2;
        const tower = k === 'v' && n.info.side === 'L' && unit === 1;
        if (k === 'x') cue(n, at, dur - at, 11 / n.info.maxHeight, { leanDeg: outward(n) * 30, swingDeg: 4, swingPeriod: 9 });
        if (tower) cue(n, at, dur - at, 1, {}, 'branco');
        if (k === 'central') cue(n, at, dur - at, 0.97, {}, 'branco');
        break;
      }
    }
  }
  return items.sort((a, b) => a.startTime - b.startTime);
}

// ── Safety: spray vs pyro ──────────────────────────────────────────────

export interface SprayRisk {
  nozzle: string;
  target: string;
  /** Distance nozzle → target (m). */
  distance: number;
}

/**
 * Pyro positions (barges) that the wind would wet with fountain spray. The
 * tallest jets reach furthest, so each nozzle is checked at its max height.
 */
export function sprayRisks(positions: readonly Position[], windSpeed: number, windDirectionDeg: number): SprayRisk[] {
  const nozzles = fountainNozzles(positions);
  const targets = positions.filter(p => p.type === 'pyro');
  const risks: SprayRisk[] = [];
  for (const t of targets) {
    let worst: SprayRisk | null = null;
    for (const n of nozzles) {
      const zone = sprayZone({ x: n.pos.x, z: n.pos.z }, n.info.maxHeight, windSpeed, windDirectionDeg);
      if (!isInSprayZone({ x: t.x, z: t.z }, zone)) continue;
      const d = Math.hypot(t.x - n.pos.x, t.z - n.pos.z);
      if (!worst || d < worst.distance) worst = { nozzle: n.pos.name, target: t.name, distance: Math.round(d) };
    }
    if (worst) risks.push(worst);
  }
  return risks;
}

// ── Point-by-point nozzles ────────────────────────────────────────────

export interface NozzleSpec2 {
  kind: 'v' | 'x' | 'central';
  /** Max jet height (m). */
  maxHeight: number;
  /** Rest lean of an X nozzle (deg, + towards the line direction). */
  lean?: number;
  /** Compass heading of the line the nozzle belongs to. */
  heading?: number;
}

export const NOZZLE_DEFAULT_HEIGHT: Record<NozzleSpec2['kind'], number> = { v: 12, x: 12, central: 25 };

/** One nozzle at (x, z), named in sequence after the fountain nozzles already in the project. */
export function makeFountainNozzle(
  spec: NozzleSpec2,
  at: { x: number; z: number; y?: number },
  existing: readonly Position[],
): Position {
  const n = existing.filter(p => p.type === 'fountain').length + 1;
  const kind = spec.kind;
  const lean = kind === 'x' ? Math.max(-40, Math.min(40, spec.lean ?? 0)) : 0;
  const height = Math.max(1, Math.min(60, spec.maxHeight || NOZZLE_DEFAULT_HEIGHT[kind]));
  return {
    id: `fonte-pt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `FT-${String(n).padStart(3, '0')} · ${kind === 'central' ? 'Central' : kind.toUpperCase()} ${Math.round(height)} m`,
    type: 'fountain',
    x: Math.round(at.x * 100) / 100,
    y: at.y ?? 0,
    z: Math.round(at.z * 100) / 100,
    heading: spec.heading ?? 0,
    pitch: 90 - lean,
    roll: 0,
    color: NOZZLE_COLOR,
    section: 'Fonte',
    fountain: { kind, maxHeight: height },
  };
}

/** Apply an edit to a nozzle (kind, height, lean) keeping its name in step. */
export function editFountainNozzle(pos: Position, patch: Partial<NozzleSpec2>): Partial<Position> {
  const cur = pos.fountain ?? { kind: 'v' as const, maxHeight: 12 };
  const kind = patch.kind ?? cur.kind;
  const maxHeight = Math.max(1, Math.min(60, patch.maxHeight ?? (patch.kind && patch.kind !== cur.kind ? NOZZLE_DEFAULT_HEIGHT[kind] : cur.maxHeight)));
  const lean = kind === 'x' ? Math.max(-40, Math.min(40, patch.lean ?? 90 - pos.pitch)) : 0;
  const label = `${kind === 'central' ? 'Central' : kind.toUpperCase()} ${Math.round(maxHeight)} m`;
  const name = /·/.test(pos.name) && /^FT-\d+/.test(pos.name) ? pos.name.replace(/·.*$/, `· ${label}`) : pos.name;
  return {
    name,
    pitch: 90 - lean,
    ...(patch.heading !== undefined ? { heading: patch.heading } : {}),
    fountain: { ...cur, kind, maxHeight },
  };
}
