/**
 * firingCues — the show as a firing system sees it.
 *
 * Every script export (Cobra, FireOne, Galaxis, RJ/ICET…) is built from these
 * rows, so they all agree with each other and with the 3D simulation:
 *
 *  - which cues are fired by a pyro firing system (shells, cakes, gerbs,
 *    confetti cannons…) and which are not (flame/CO2/cold-spark machines run
 *    on DMX, water and lights are not pyro);
 *  - where each cue is wired: the address set in Endereçamento
 *    (`item.fireAddress`); cues without one get the next free output, never
 *    one that is already wired;
 *  - when: `fireTime` is the ignition — the cue's start on the timeline, the
 *    moment the simulation launches it — and `effectTime = fireTime + prefire`
 *    is when the effect appears (the shell breaks). The prefire is the same
 *    lift the simulation flies, at the cue's caliber.
 *
 * Problems that would make a script wrong in the field are reported, not
 * patched over: a cue whose effect is unknown, two different cues on one
 * output, an output the module type does not have.
 */
import type { Effect } from '@/data/effectLibrary';
import type { Position, TimelineItem } from '@/types/projectTypes';
import { resolveCueEffect } from '@/lib/cueEffect';
import { effectFamily, type EffectFamily } from '@/data/effectTaxonomy';
import { getTypedPrefire, getTypedDuration, type FinalePartType } from '@/lib/pyroPhysics';

export type FiringCueKind = 'pyro' | 'flame';

export interface FiringCue {
  /** 1-based, in firing order. */
  seq: number;
  itemId: string;
  module: number;
  slat: number;
  /** Output on the slat. */
  pin: number;
  /** Output on the module (slats numbered one after the other). */
  modulePin: number;
  /** True when the address came from Endereçamento, false when it was assigned here. */
  wired: boolean;
  /** Ignition time (s): when the firing system fires the output. */
  fireTime: number;
  /** Lift/prefire (s) between ignition and the effect. */
  prefire: number;
  /** When the effect appears (s) = fireTime + prefire. */
  effectTime: number;
  /** Effect duration (s), as the simulation plays it. */
  duration: number;
  /** Duration declared by the effect (s), before part-type modelling. */
  declaredDuration?: number;
  effectName: string;
  /** Inches, when the device has a caliber. */
  caliber?: number;
  /** `3"` or `N/A`. */
  caliberLabel: string;
  kind: FiringCueKind;
  family: EffectFamily;
  posName: string;
  x: number; y: number; z: number;
  heading: number;
  pitch: number;
  /** Tilt of the cue (deg). */
  angle: number;
  chainRef?: string;
}

export interface FiringIssue {
  level: 'error' | 'warning';
  message: string;
  itemIds?: string[];
}

export interface FiringScript {
  cues: FiringCue[];
  issues: FiringIssue[];
  errors: number;
  warnings: number;
  /** Cues that need no pyro output (DMX machines, water, light…), by family. */
  skipped: Partial<Record<EffectFamily, number>>;
}

export interface FiringCueOptions {
  /** Outputs per slat for cues numbered here (default: the system's per-module count). */
  pinsPerSlat?: number;
  /** Slats per module for cues numbered here (default 1). */
  slatsPerModule?: number;
  /** Highest output on one module the target system has; a wired pin above it is an error. */
  maxModulePin?: number;
  /** Highest module address the target system accepts. */
  maxModule?: number;
  /** Which devices the script drives (default: pyro). */
  kinds?: FiringCueKind[];
}

/** Families fired by an e-match on a pyro firing system. */
const PYRO_FAMILIES = new Set<EffectFamily>([
  'bombas', 'foguetes', 'minas', 'cometas', 'velas', 'baterias', 'leques',
  'cascatas', 'vulcoes', 'girandolas', 'confete',
]);

function cueKind(effect: Effect, family: EffectFamily): FiringCueKind | null {
  if (family === 'chamas') return 'flame';
  if (effect.type === 'firework') return 'pyro';
  if (effect.type === 'sfx' && PYRO_FAMILIES.has(family)) return 'pyro';
  return null;
}

/** Position the cue fires from: its linked position, else the nearest pyro position. */
function cuePosition(item: TimelineItem, positions: Position[]): Position | undefined {
  if (item.positionId) {
    const p = positions.find(pp => pp.id === item.positionId);
    if (p) return p;
  }
  let best: Position | undefined;
  let bestD = Infinity;
  for (const p of positions) {
    if (p.type !== 'pyro') continue;
    const d = Math.hypot(p.x - item.position.x, p.z - item.position.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function buildFiringCues(
  items: TimelineItem[],
  positions: Position[],
  opts: FiringCueOptions = {},
): FiringScript {
  const kinds = new Set<FiringCueKind>(opts.kinds ?? ['pyro']);
  const issues: FiringIssue[] = [];
  const skipped: Partial<Record<EffectFamily, number>> = {};

  // 1. Cues this system fires, in firing order.
  const unknown: string[] = [];
  const rows: { item: TimelineItem; effect: Effect; family: EffectFamily; kind: FiringCueKind }[] = [];
  for (const item of items) {
    const effect = resolveCueEffect(item);
    if (!effect) { unknown.push(item.id); continue; }
    const family = effectFamily(effect);
    const kind = cueKind(effect, family);
    if (!kind || !kinds.has(kind)) { skipped[family] = (skipped[family] ?? 0) + 1; continue; }
    rows.push({ item, effect, family, kind });
  }
  if (unknown.length) {
    issues.push({
      level: 'error',
      message: `${unknown.length} cue(s) com efeito que não existe mais na biblioteca — não entrariam no script. Troque ou remova esses cues.`,
      itemIds: unknown,
    });
  }
  rows.sort((a, b) => a.item.startTime - b.item.startTime || a.item.id.localeCompare(b.item.id));

  // 2. Addresses: wired ones first, then the next free output for the rest.
  const pinsPerSlat = Math.max(1, opts.pinsPerSlat ?? opts.maxModulePin ?? 32);
  const slatsPerModule = Math.max(1, opts.slatsPerModule ?? 1);
  const perModule = pinsPerSlat * slatsPerModule;
  const used = new Map<string, { time: number; ids: string[] }>();
  const key = (m: number, p: number) => `${m}:${p}`;

  const wiredOf = (item: TimelineItem) => {
    const a = item.fireAddress;
    if (!a || !(a.module >= 1) || !(a.pin >= 1)) return null;
    const slat = a.slat >= 1 ? a.slat : 1;
    const modulePin = (slat - 1) * (a.pinsPerSlat ?? pinsPerSlat) + a.pin;
    return { module: a.module, slat, pin: a.pin, modulePin };
  };

  for (const { item } of rows) {
    const w = wiredOf(item);
    if (!w) continue;
    const k = key(w.module, w.modulePin);
    const prev = used.get(k);
    if (prev) prev.ids.push(item.id);
    else used.set(k, { time: item.startTime, ids: [item.id] });
  }

  let next = 0;
  const nextFree = () => {
    for (;;) {
      const module = Math.floor(next / perModule) + 1;
      const modulePin = (next % perModule) + 1;
      next++;
      if (!used.has(key(module, modulePin))) return { module, modulePin };
    }
  };

  const cues: FiringCue[] = [];
  let autoCount = 0;
  for (const { item, effect, family, kind } of rows) {
    const w = wiredOf(item);
    let module: number, slat: number, pin: number, modulePin: number;
    if (w) {
      ({ module, slat, pin, modulePin } = w);
    } else {
      const f = nextFree();
      module = f.module;
      modulePin = f.modulePin;
      slat = Math.floor((modulePin - 1) / pinsPerSlat) + 1;
      pin = ((modulePin - 1) % pinsPerSlat) + 1;
      used.set(key(module, modulePin), { time: item.startTime, ids: [item.id] });
      autoCount++;
    }

    const pt = (effect.partType || (kind === 'flame' ? 'flame' : 'shell')) as FinalePartType;
    const caliber = effect.caliber && effect.caliber > 0 ? effect.caliber : undefined;
    const prefire = kind === 'pyro' ? getTypedPrefire(pt, caliber ?? 4, effect.prefire) : 0;
    const duration = item.durationOverride ?? (kind === 'flame'
      ? effect.duration
      : getTypedDuration(pt, caliber ?? 4, effect.duration, effect.shotCount));
    const pos = cuePosition(item, positions);
    const at = pos ?? item.position;

    cues.push({
      seq: 0,
      itemId: item.id,
      module, slat, pin, modulePin,
      wired: !!w,
      fireTime: round3(item.startTime),
      prefire: round3(prefire),
      effectTime: round3(item.startTime + prefire),
      duration: round3(duration || 0),
      declaredDuration: item.durationOverride ?? effect.duration,
      effectName: effect.name,
      caliber,
      caliberLabel: caliber ? `${Number.isInteger(caliber) ? caliber : caliber.toFixed(1)}"` : 'N/A',
      kind,
      family,
      posName: pos?.name ?? item.positionName ?? 'SEM POSIÇÃO',
      x: round3(at.x), y: round3(at.y), z: round3(at.z),
      heading: item.cueHeading ?? pos?.heading ?? 0,
      pitch: item.cuePitch ?? pos?.pitch ?? 90,
      angle: item.tilt ?? 0,
      chainRef: item.chainRef,
    });
  }
  cues.forEach((c, i) => { c.seq = i + 1; });

  // 3. Checks.
  const byOutput = new Map<string, FiringCue[]>();
  for (const c of cues) {
    const k = key(c.module, c.modulePin);
    const list = byOutput.get(k);
    if (list) list.push(c); else byOutput.set(k, [c]);
  }
  for (const list of byOutput.values()) {
    if (list.length < 2) continue;
    const times = new Set(list.map(c => c.fireTime));
    const c0 = list[0];
    if (times.size > 1) {
      issues.push({
        level: 'error',
        message: `Módulo ${c0.module} pino ${c0.modulePin}: ${list.length} cues em tempos diferentes (${[...times].map(t => `${t}s`).join(', ')}). Um pino só dispara uma vez — o segundo efeito sairia junto com o primeiro.`,
        itemIds: list.map(c => c.itemId),
      });
    } else {
      issues.push({
        level: 'warning',
        message: `Módulo ${c0.module} pino ${c0.modulePin}: ${list.length} efeitos ligados juntos em ${c0.fireTime}s (em paralelo — confira a resistência da linha).`,
        itemIds: list.map(c => c.itemId),
      });
    }
  }

  if (opts.maxModulePin) {
    const over = cues.filter(c => c.modulePin > opts.maxModulePin!);
    if (over.length) {
      issues.push({
        level: 'error',
        message: `${over.length} cue(s) em pino acima de ${opts.maxModulePin}, que este sistema não tem por módulo (ex.: módulo ${over[0].module} pino ${over[0].modulePin}).`,
        itemIds: over.map(c => c.itemId),
      });
    }
  }
  if (opts.maxModule) {
    const over = cues.filter(c => c.module > opts.maxModule!);
    if (over.length) {
      issues.push({
        level: 'error',
        message: `${over.length} cue(s) em módulo acima de ${opts.maxModule}, o máximo deste sistema.`,
        itemIds: over.map(c => c.itemId),
      });
    }
  }

  if (autoCount > 0) {
    issues.push({
      level: 'warning',
      message: autoCount === cues.length
        ? `Nenhum cue tem endereço: módulo/pino foram numerados em ordem de tempo. Monte o campo conforme este script, ou atribua os endereços em Endereçamento.`
        : `${autoCount} de ${cues.length} cues sem endereço receberam o próximo pino livre. Confira com a fiação.`,
    });
  }

  const noPos = cues.filter(c => c.posName === 'SEM POSIÇÃO');
  if (noPos.length) {
    issues.push({ level: 'warning', message: `${noPos.length} cue(s) sem posição de disparo.`, itemIds: noPos.map(c => c.itemId) });
  }

  return {
    cues,
    issues,
    errors: issues.filter(i => i.level === 'error').length,
    warnings: issues.filter(i => i.level === 'warning').length,
    skipped,
  };
}
