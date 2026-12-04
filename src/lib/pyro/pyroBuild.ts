/**
 * pyroBuild — turns one timeline cue into the particles the GPU draws.
 *
 * Every particle is written once, here, with its emission time, start
 * position and velocity, drag, gravity, colours and tail. The shader then
 * evaluates the closed-form motion (pyroMotion) at the playhead, so the cue
 * looks the same whether the show plays, scrubs or jumps.
 *
 * Coordinates are local to the cue's launch point (the group origin).
 * Timing follows the firing script: the shell leaves the mortar at t = 0 (the
 * cue start) and breaks at t = prefire, at the break height of its caliber.
 */
import {
  getBreakHeight, getBreakSpeed, getLiftTime, getRocketApogee, getStarCount,
  getStarLifetime, getStarSpread,
} from '@/lib/pyroPhysics';
import type { PyroLook, BurstShape, TailKind, StarModifier } from './pyroLook';
import {
  apexTime, gauss, launchVelocity, positionAt, rng, speedForApex, velocityAt,
  type Vec3, type Wind2,
} from './pyroMotion';

// ── Buffers ───────────────────────────────────────────────────────────

/** Floats per glowing star (6 × vec4). */
export const GLOW_STRIDE = 24;
/** Floats per matte particle — smoke, paper, bubbles, snow (5 × vec4). */
export const MATTE_STRIDE = 20;

export interface PyroFlash {
  /** Seconds from the cue start. */
  t: number;
  pos: Vec3;
  color: string;
  /** Relative light output (1 ≈ a 3" shell). */
  power: number;
}

export interface PyroBatch {
  /** Stars without a tail. */
  heads: Float32Array;
  /** Stars that shed a tail (drawn with trail samples). */
  tailed: Float32Array;
  matte: Float32Array;
  /** Seconds from the cue start until the last particle is gone. */
  span: number;
  /** Bursts, for scene lighting. */
  flashes: PyroFlash[];
  /** Number of particles (heads + tailed + matte). */
  count: number;
}

export interface PyroBuildInput {
  look: PyroLook;
  /** Inches. */
  caliber: number;
  /** Unit launch direction of the position/cue (y up). */
  dir: Vec3;
  /** Heading of the position (deg): fans, waterfalls and set pieces face it. */
  heading: number;
  /** Scene effect scale (heights and sizes). */
  scale: number;
  /** Lift time (s) — the script's prefire. */
  prefire: number;
  /** Burn time (s) of continuous devices; cake/candle firing span. */
  duration: number;
  /** Declared height (m), already scaled, when the device has one. */
  height?: number;
  /** Tilt of rings and shaped shells (deg); random when absent. */
  angle?: number;
  /** Text of a lancework set piece. */
  text?: string;
  seed: number;
  wind: Wind2;
  /** Particle density (1 = full). */
  density: number;
}

// ── Star and spark styles ─────────────────────────────────────────────

const MOD_CODE: Record<StarModifier, number> = { none: 0, strobe: 1, crackle: 2, glitter: 3 };
const FLAG_FLASH = 16;
const FLAG_NOHEAD = 32;
const FLAG_EMBER = 64;
const FLAG_FLUTTER = 128;

interface TailStyle { life: number; color?: string; code: number }

/** Spark life (s), colour and drift code (0 comet, 1 falling sparks, 2 hanging brocade, 3 glitter). */
const TAIL: Record<TailKind, TailStyle> = {
  none: { life: 0, code: 0 },
  comet: { life: 0.32, code: 0 },
  charcoal: { life: 0.9, color: '#FF8A32', code: 1 },
  brocade: { life: 1.5, color: '#FFC266', code: 2 },
  willow: { life: 2.4, color: '#FFAA44', code: 2 },
  glitter: { life: 0.8, color: '#FFF0C8', code: 3 },
  silver: { life: 0.55, color: '#EEF3FF', code: 1 },
};

function hexToLinear(hex: string): Vec3 {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? '').trim());
  const n = m ? parseInt(m[1], 16) : 0xffd27a;
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)];
}

const colorCache = new Map<string, Vec3>();
function lin(hex: string): Vec3 {
  let v = colorCache.get(hex);
  if (!v) { v = hexToLinear(hex); colorCache.set(hex, v); }
  return v;
}

interface Star {
  t0: number; life: number; tau: number; g: number;
  p: Vec3; v: Vec3; size: number;
  color: string; changeTo?: string; changeAt?: number;
  mod?: StarModifier; tail?: TailKind; tailColor?: string; tailLife?: number;
  flash?: boolean; noHead?: boolean; ember?: boolean;
  /** Drifts side to side as it falls (falling leaves). */
  flutter?: boolean;
}

interface Matte {
  t0: number; life: number; tau: number; g: number;
  p: Vec3; v: Vec3; size: number; growth: number;
  color: string; opacity: number;
  /** 0 smoke, 1 paper, 2 bubble, 3 snow. */
  kind: 0 | 1 | 2 | 3;
  fadeIn?: number;
}

class Sink {
  heads: number[] = [];
  tailed: number[] = [];
  matte: number[] = [];
  span = 0;
  flashes: PyroFlash[] = [];
  constructor(private r: () => number) {}

  star(s: Star) {
    const tail = TAIL[s.tail ?? 'none'];
    const tailLife = s.tailLife ?? tail.life;
    const out = tailLife > 0 ? this.tailed : this.heads;
    const c0 = lin(s.color);
    const c1 = lin(s.changeTo ?? s.color);
    const tc = lin(s.tailColor ?? tail.color ?? s.color);
    const flags = MOD_CODE[s.mod ?? 'none'] + tail.code * 4
      + (s.flash ? FLAG_FLASH : 0) + (s.noHead ? FLAG_NOHEAD : 0) + (s.ember ? FLAG_EMBER : 0)
      + (s.flutter ? FLAG_FLUTTER : 0);
    out.push(
      s.t0, s.life, s.tau, s.g,
      s.p[0], s.p[1], s.p[2], s.size,
      s.v[0], s.v[1], s.v[2], this.r(),
      c0[0], c0[1], c0[2], flags,
      c1[0], c1[1], c1[2], s.changeTo ? (s.changeAt ?? 0.5) : 2,
      tc[0], tc[1], tc[2], tailLife,
    );
    this.span = Math.max(this.span, s.t0 + s.life + tailLife);
  }

  puff(m: Matte) {
    const c = lin(m.color);
    this.matte.push(
      m.t0, m.life, m.tau, m.g,
      m.p[0], m.p[1], m.p[2], m.size,
      m.v[0], m.v[1], m.v[2], this.r(),
      c[0], c[1], c[2], m.opacity,
      m.kind, m.growth, m.fadeIn ?? 0.3, 0,
    );
    this.span = Math.max(this.span, m.t0 + m.life);
  }
}

// ── Vector helpers ────────────────────────────────────────────────────

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Two unit vectors perpendicular to `n`. */
function basis(n: Vec3): [Vec3, Vec3] {
  const ref: Vec3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(n, ref));
  return [u, cross(n, u)];
}

function randomUnit(r: () => number): Vec3 {
  const z = r() * 2 - 1;
  const a = r() * Math.PI * 2;
  const s = Math.sqrt(1 - z * z);
  return [s * Math.cos(a), z, s * Math.sin(a)];
}

/** Direction inside a cone of half-angle `half` (rad) around `axis`. */
function coneDir(axis: Vec3, half: number, r: () => number): Vec3 {
  const [u, w] = basis(axis);
  const cosT = 1 - r() * (1 - Math.cos(half));
  const sinT = Math.sqrt(1 - cosT * cosT);
  const a = r() * Math.PI * 2;
  return norm(add(mul(axis, cosT), add(mul(u, sinT * Math.cos(a)), mul(w, sinT * Math.sin(a)))));
}

/** Evenly spread directions on a sphere (Fibonacci), lightly jittered. */
function sphereDirs(n: number, r: () => number): Vec3[] {
  const out: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const rot = r() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const rad = Math.sqrt(1 - y * y);
    const a = i * golden + rot;
    out.push(norm([rad * Math.cos(a) + gauss(r) * 0.03, y + gauss(r) * 0.03, rad * Math.sin(a) + gauss(r) * 0.03]));
  }
  return out;
}

/** Horizontal aim of a heading, as the pyro position pins draw it (0° → −z). */
function horizontal(headingDeg: number): Vec3 {
  const h = (headingDeg * Math.PI) / 180;
  return [Math.sin(h), 0, -Math.cos(h)];
}

/**
 * Launch direction of a cue: the position's aim (heading, pitch — the line
 * the pin draws), then the cue's Finale tilt (degrees from that axis) towards
 * its pan (0 = forward along the heading, 90 = to the side).
 */
export function launchDirection(heading: number, pitch: number, pan = 90, tilt = 0): Vec3 {
  const h = (heading * Math.PI) / 180;
  const p = (pitch * Math.PI) / 180;
  const dir: Vec3 = [Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)];
  if (!tilt) return norm(dir);
  const facing = horizontal(heading);
  const across: Vec3 = [-facing[2], 0, facing[0]];
  const a = (pan * Math.PI) / 180;
  const lean = norm(add(mul(facing, Math.cos(a)), mul(across, Math.sin(a))));
  const t = (tilt * Math.PI) / 180;
  return norm(add(mul(dir, Math.cos(t)), mul(lean, Math.sin(t))));
}

const count = (n: number, density: number) => Math.max(1, Math.round(n * density));

// ── 3×5 font for lancework text ───────────────────────────────────────

const FONT: Record<string, string> = {
  A: '111101111101101', B: '110101110101110', C: '111100100100111', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '111100101101111', H: '101101111101101',
  I: '111010010010111', J: '001001001101111', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '111101101101111', P: '111101111100100',
  Q: '111101101111001', R: '111101110101101', S: '111100111001111', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', '0': '111101101101111', '1': '010110010010111',
  '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111',
  '6': '111100111101111', '7': '111001001001001', '8': '111101111101111', '9': '111101111001111',
  '!': '010010010000010', '-': '000000111000000', '&': '010101010101011', '♥': '000101111111010',
};

// ── Builder ───────────────────────────────────────────────────────────

interface Ctx {
  sink: Sink;
  r: () => number;
  inp: PyroBuildInput;
  look: PyroLook;
  /** Across-the-audience axis (horizontal, perpendicular to the heading). */
  across: Vec3;
  /** Facing axis (horizontal heading). */
  facing: Vec3;
}

function starColor(c: Ctx, i: number, dir?: Vec3): string {
  const { look } = c;
  if (look.shape === 'half' && look.palette && dir) return dir[0] * c.across[0] + dir[2] * c.across[2] >= 0 ? look.palette[0] : look.palette[1];
  if (look.palette) return look.palette[i % look.palette.length];
  return look.color;
}

function smokeCloud(c: Ctx, t0: number, at: Vec3, radius: number, n: number, tint = '#8E8A86', opacity = 0.12) {
  for (let i = 0; i < count(n, Math.max(0.35, c.inp.density)); i++) {
    const d = randomUnit(c.r);
    c.sink.puff({
      t0: t0 + c.r() * 0.3,
      life: 9 + c.r() * 7,
      tau: 2.5, g: -0.02,
      p: add(at, mul(d, radius * 0.35 * c.r())),
      v: mul(d, 1 + c.r() * 2),
      size: radius * (0.35 + c.r() * 0.25),
      growth: 2.4,
      color: tint, opacity, kind: 0,
    });
  }
}

/** One aerial burst of the look's shape at `at`, at time `t0`. */
function burst(c: Ctx, t0: number, at: Vec3, base: Vec3, caliber: number, opts: { countScale?: number; smoke?: boolean; color?: string } = {}) {
  const { look, r, sink, inp } = c;
  const speed0 = getBreakSpeed(caliber) * inp.scale;
  const tau0 = getStarSpread(caliber) / getBreakSpeed(caliber);
  const life0 = getStarLifetime(caliber);
  const n0 = getStarCount(caliber) * (opts.countScale ?? 1);
  const size0 = (0.45 + caliber * 0.07) * Math.sqrt(inp.scale);
  const radius = speed0 * tau0;
  const shape: BurstShape = look.shape;
  const tail = look.tail;
  const mod = look.mod;

  sink.flashes.push({ t: t0, pos: at, color: opts.color ?? look.color, power: Math.pow(caliber / 3, 1.3) * (shape === 'salute' ? 3 : 1) });
  // Break flash: a short white-hot glow where the burst charge fires.
  sink.star({
    t0, life: shape === 'salute' ? 0.22 : 0.12, tau: 1, g: 0, p: at, v: base,
    size: radius * (shape === 'salute' ? 0.5 : 0.28), color: shape === 'salute' ? '#FFFFFF' : '#FFF4E0', flash: true,
  });

  const emit = (dir: Vec3, k: { speed?: number; tau?: number; life?: number; size?: number; i: number; color?: string; tail?: TailKind; mod?: StarModifier; g?: number; noChange?: boolean; ember?: boolean; flutter?: boolean; spread?: number }) => {
    const jitter = 1 + gauss(r) * (k.spread ?? 0.06);
    sink.star({
      t0: t0 + r() * 0.015,
      life: (k.life ?? life0) * (0.88 + r() * 0.24),
      tau: (k.tau ?? tau0) * (0.92 + r() * 0.16),
      g: k.g ?? 1,
      p: at,
      v: add(base, mul(dir, (k.speed ?? speed0) * jitter)),
      size: (k.size ?? size0) * (0.85 + r() * 0.3),
      color: k.color ?? opts.color ?? starColor(c, k.i, dir),
      changeTo: k.noChange ? undefined : look.changeTo,
      changeAt: 0.45 + r() * 0.1,
      mod: k.mod ?? mod,
      tail: k.tail ?? tail,
      ember: k.ember,
      flutter: k.flutter,
    });
  };

  const sphere = (n: number, k: Omit<Parameters<typeof emit>[1], 'i'> = {}) =>
    sphereDirs(count(n, inp.density), r).forEach((d, i) => emit(d, { ...k, i }));

  // Plane of rings and shaped shells.
  const tilt = ((inp.angle ?? (15 + r() * 50)) * Math.PI) / 180;
  const spin = r() * Math.PI * 2;
  const ringNormal = norm(add(mul([0, 1, 0], Math.cos(tilt)), mul(add(mul(c.across, Math.cos(spin)), mul(c.facing, Math.sin(spin))), Math.sin(tilt))));
  const [ru, rw] = basis(ringNormal);

  switch (shape) {
    case 'willow':
      sphere(n0 * 0.7, { speed: speed0 * 1.35, tau: 0.42, life: life0 * 2.6, ember: true });
      break;
    case 'horsetail':
      for (let i = 0; i < count(n0 * 0.6, inp.density); i++) {
        // Thrown up and out together, then the tails fall as one hanging plume.
        const d = norm([gauss(r) * 0.45, 0.9, gauss(r) * 0.45]);
        emit(d, { i, speed: speed0 * 0.75, tau: 0.5, life: life0 * 2.4, ember: true, spread: 0.02 });
      }
      break;
    case 'kamuro':
      sphere(n0 * 0.75, { speed: speed0 * 1.3, tau: 0.55, life: life0 * 2.2, ember: true });
      break;
    case 'chrysanthemum':
      sphere(n0, { life: life0 * 1.15 });
      break;
    case 'dahlia':
      sphere(n0 * 0.32, { size: size0 * 1.8, life: life0 * 1.25 });
      break;
    case 'palm': {
      const arms = count(Math.min(16, 7 + caliber * 1.2), Math.max(0.6, inp.density));
      for (let i = 0; i < arms; i++) {
        const d = norm(add(randomUnit(r), [0, 0.45, 0]));
        emit(d, { i, speed: speed0 * 1.15, tau: 1.15, life: life0 * 1.4, size: size0 * 2.2, tail: look.tail === 'none' ? 'charcoal' : look.tail, ember: true });
        // Thick trunk of sparks behind each arm.
        emit(d, { i, speed: speed0 * 1.15, tau: 1.15, life: life0 * 1.4, size: size0 * 0.1, tail: 'brocade', mod: 'none' });
      }
      break;
    }
    case 'ring': case 'saturn': {
      const nRing = count(n0 * (shape === 'saturn' ? 0.45 : 0.55), inp.density);
      for (let i = 0; i < nRing; i++) {
        const a = (i / nRing) * Math.PI * 2;
        const d = norm(add(add(mul(ru, Math.cos(a)), mul(rw, Math.sin(a))), mul(ringNormal, gauss(r) * 0.03)));
        emit(d, { i, speed: speed0 * 1.05, tail: shape === 'saturn' ? 'glitter' : look.tail });
      }
      if (shape === 'saturn') sphere(n0 * 0.4, { speed: speed0 * 0.5, tail: 'none' });
      break;
    }
    case 'heart': case 'smiley': {
      const pts: [number, number][] = [];
      const nShape = count(n0 * 0.5, inp.density);
      if (shape === 'heart') {
        for (let i = 0; i < nShape; i++) {
          const t = (i / nShape) * Math.PI * 2;
          pts.push([16 * Math.pow(Math.sin(t), 3) / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]);
        }
      } else {
        const face = Math.round(nShape * 0.6);
        for (let i = 0; i < face; i++) { const t = (i / face) * Math.PI * 2; pts.push([Math.cos(t), Math.sin(t)]); }
        const mouth = Math.round(nShape * 0.28);
        for (let i = 0; i < mouth; i++) { const t = Math.PI * (1.15 + 0.7 * (i / Math.max(1, mouth - 1))); pts.push([0.55 * Math.cos(t), 0.55 * Math.sin(t)]); }
        pts.push([-0.35, 0.35], [0.35, 0.35], [-0.32, 0.4], [0.32, 0.4]);
      }
      // Face the audience: the shape lies in the vertical plane across the heading.
      const lean = ((inp.angle ?? 0) * Math.PI) / 180;
      const up: Vec3 = [-Math.sin(lean) * c.facing[0], Math.cos(lean), -Math.sin(lean) * c.facing[2]];
      pts.forEach(([x, y], i) => {
        const d = add(mul(c.across, x), mul(up, y));
        const l = Math.hypot(d[0], d[1], d[2]) || 1;
        emit(norm(d), { i, speed: speed0 * l, tail: 'none' });
      });
      break;
    }
    case 'crossette': {
      const nC = count(Math.min(24, 8 + caliber * 2), Math.max(0.6, inp.density));
      const split = life0 * 0.45;
      sphereDirs(nC, r).forEach((d, i) => {
        const v = add(base, mul(d, speed0 * 0.9));
        const color = starColor(c, i, d);
        // The initial stroke: a bright comet until the split.
        sink.star({ t0, life: split, tau: tau0, g: 1, p: at, v, size: size0 * 1.5, color, tail: 'comet', tailLife: 0.45 });
        const ps = positionAt(at, v, tau0, 1, inp.wind, split);
        const vs = velocityAt(v, tau0, 1, inp.wind, split);
        const [u, w] = basis(norm(vs));
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + r() * 0.3;
          const dd = norm(add(mul(u, Math.cos(a)), mul(w, Math.sin(a))));
          sink.star({ t0: t0 + split, life: life0 * 0.6, tau: 0.6, g: 1, p: ps, v: add(mul(vs, 0.6), mul(dd, speed0 * 0.45)), size: size0, color, changeTo: look.changeTo, tail: look.tail === 'none' ? 'comet' : look.tail, mod });
        }
        // The split: a crisp white pop where the star breaks into four arms.
        sink.star({ t0: t0 + split, life: 0.12, tau: 1, g: 0, p: ps, v: vs, size: size0 * 6, color: '#FFFFFF', flash: true });
      });
      break;
    }
    case 'spider':
      sphere(n0 * 0.5, { speed: speed0 * 1.9, tau: 0.32, life: life0 * 0.8, tail: 'brocade', ember: true });
      break;
    case 'falling_leaves':
      // Separate points of light that drift down and sway like leaves.
      sphere(n0 * 0.35, { speed: speed0 * 0.7, tau: 0.3, life: life0 * 3, size: size0 * 1.2, mod: 'glitter', tail: 'none', flutter: true });
      break;
    case 'strobe':
      sphere(n0 * 0.8, { life: life0 * 1.7, mod: 'strobe' });
      break;
    case 'glitter':
      sphere(n0 * 0.8, { life: life0 * 1.4, tail: 'glitter' });
      break;
    case 'salute':
      sphere(n0 * 0.5, { speed: speed0 * 1.6, tau: 0.22, life: 0.45, size: size0 * 0.5, color: '#FFFFFF', tail: 'none', mod: 'none' });
      break;
    case 'smoke': {
      // Daytime smoke shell: coloured smoke where the stars would be.
      for (let i = 0; i < count(26 + caliber * 6, Math.max(0.5, inp.density)); i++) {
        const d = randomUnit(r);
        sink.puff({ t0, life: 10 + r() * 6, tau: 0.6, g: -0.01, p: at, v: add(base, mul(d, speed0 * 0.8)), size: radius * 0.18, growth: 3, color: look.color, opacity: 0.4, kind: 0, fadeIn: 0.05 });
      }
      return;
    }
    case 'half':
      sphere(n0);
      break;
    case 'bowtie': case 'jellyfish': {
      const n = count(n0 * 0.7, inp.density);
      sphereDirs(n * 2, r).filter(d => (shape === 'jellyfish' ? d[1] > 0 : Math.abs(d[1]) > 0.35)).slice(0, n)
        .forEach((d, i) => emit(d, { i }));
      if (shape === 'jellyfish') {
        for (let i = 0; i < count(n0 * 0.25, inp.density); i++) emit(norm([gauss(r) * 0.25, -1, gauss(r) * 0.25]), { i, speed: speed0 * 0.5, tau: 0.5, life: life0 * 2, tail: 'glitter', color: '#FFF0C8' });
      }
      break;
    }
    case 'butterfly':
      sphere(n0 * 0.6, { life: life0 * 1.3, tail: 'glitter', mod: 'glitter' });
      break;
    case 'comet':
      emit(c.inp.dir, { i: 0, speed: speed0 * 0.4, size: size0 * 2.5, tail: 'comet', life: life0 * 1.3 });
      break;
    case 'peony':
    default:
      sphere(n0);
      break;
  }

  if (look.pistil) sphere(n0 * 0.28, { speed: speed0 * 0.38, color: look.pistil, noChange: true, tail: 'none' });
  if (opts.smoke !== false) smokeCloud(c, t0, at, radius, 5 + caliber * 1.5);
}

/** A shell lifted from `from` to its break point in `lift` seconds, then its burst(s). */
function shell(c: Ctx, t0: number, from: Vec3, dir: Vec3, caliber: number, lift: number, breakH: number, opts: { countScale?: number; smoke?: boolean; tail?: boolean; color?: string } = {}) {
  const { inp, look, sink, r } = c;
  const to = add(from, mul(dir, breakH));
  const tauLift = 3;
  const v0 = launchVelocity(from, to, tauLift, 1, inp.wind, Math.max(0.2, lift));
  const vBreak = velocityAt(v0, tauLift, 1, inp.wind, lift);
  const visibleTail = opts.tail ?? look.risingTail;
  // The rising shell: a dim ember with a faint spark tail; a bright comet for "tail" shells.
  sink.star({
    t0, life: lift, tau: tauLift, g: 1, p: from, v: v0,
    size: visibleTail ? 0.55 + caliber * 0.08 : 0.3,
    color: visibleTail ? (look.tail === 'silver' ? '#EEF3FF' : '#FFC266') : '#B85A1C',
    tail: 'charcoal', tailLife: visibleTail ? 0.7 : 0.28,
    tailColor: visibleTail ? undefined : '#A04A14',
  });
  // Mortar flash and smoke at the tube.
  sink.star({ t0, life: 0.07, tau: 1, g: 0, p: from, v: [0, 0, 0], size: 1.5 + caliber * 0.4, color: '#FFD9A0', flash: true });
  if (opts.smoke !== false) {
    sink.puff({ t0, life: 5 + r() * 3, tau: 1.5, g: -0.03, p: from, v: mul(dir, 3), size: 0.8 + caliber * 0.3, growth: 3, color: '#7A7570', opacity: 0.16, kind: 0, fadeIn: 0.05 });
  }

  const breaks = Math.max(1, look.breaks);
  for (let b = 0; b < breaks; b++) {
    const tb = t0 + lift + b * 0.45;
    const off: Vec3 = b === 0 ? [0, 0, 0] : [gauss(r) * breakH * 0.08, breakH * 0.06 * b, gauss(r) * breakH * 0.08];
    const at = b === 0 ? to : add(positionAt(to, vBreak, tauLift, 1, inp.wind, b * 0.45), off);
    const color = look.palette && breaks > 1 ? look.palette[b % look.palette.length] : opts.color;
    burst(c, tb, at, mul(vBreak, 0.15), caliber, { countScale: (opts.countScale ?? 1) / (breaks > 1 ? 1.6 : 1), smoke: opts.smoke, color });
  }
}

/** Stars thrown from the tube: a mine (n stars) or a single comet star (n = 1). */
function mine(c: Ctx, t0: number, from: Vec3, axis: Vec3, height: number, n: number, opts: { cone?: number; size?: number; comet?: boolean; color?: string; smoke?: boolean } = {}) {
  const { look, r, sink } = c;
  const comet = opts.comet ?? n === 1;
  const tau = comet ? 2.2 : 0.9;
  const speed = speedForApex(height * (comet ? 1 : 0.92), tau);
  const life = apexTime(speed, tau) * (comet ? 1.02 : 1.25);
  const tail: TailKind = comet ? (look.tail === 'none' ? 'comet' : look.tail) : look.tail;
  const size = opts.size ?? (comet ? 0.9 + height * 0.012 : 0.45 + height * 0.006);
  for (let i = 0; i < n; i++) {
    const d = n === 1 ? axis : coneDir(axis, opts.cone ?? 0.2, r);
    const s = speed * (n === 1 ? 1 : 0.8 + r() * 0.3);
    const v = mul(d, s);
    const color = opts.color ?? starColor(c, i);
    sink.star({ t0: t0 + (n === 1 ? 0 : r() * 0.08), life: life * (0.85 + r() * 0.25), tau, g: 1, p: from, v, size: size * (0.85 + r() * 0.3), color, changeTo: look.changeTo, changeAt: 0.55, mod: look.mod, tail, ember: tail === 'brocade' || tail === 'willow' });
    if (comet) {
      // Spark tail shed by the comet body.
      sink.star({ t0, life, tau, g: 1, p: from, v, size: 0, color, tail: look.tail === 'silver' ? 'silver' : 'charcoal', noHead: true });
    }
  }
  sink.star({ t0, life: 0.09, tau: 1, g: 0, p: from, v: [0, 0, 0], size: 2 + height * 0.04, color: '#FFE2B0', flash: true });
  sink.flashes.push({ t: t0, pos: add(from, mul(axis, 2)), color: look.color, power: 0.4 });
  if (opts.smoke !== false) {
    sink.puff({ t0, life: 6 + r() * 3, tau: 1.2, g: -0.03, p: from, v: mul(axis, 4), size: 1.2, growth: 3.5, color: '#7A7570', opacity: 0.18, kind: 0, fadeIn: 0.05 });
  }
}

/** A continuous spray from one point (gerb, volcano, cold sparks). */
function spray(c: Ctx, t0: number, dur: number, from: Vec3, axis: Vec3, height: number, opts: { rate: number; cone: number; tau: number; life: number; size: number; color: string; mod?: StarModifier; smoke?: boolean }) {
  const { r, sink, inp } = c;
  const speed = speedForApex(height, opts.tau);
  const n = Math.min(6000, count(opts.rate * dur, inp.density));
  for (let i = 0; i < n; i++) {
    const te = t0 + (i / n) * dur;
    const ramp = Math.min(1, (te - t0) / 0.25, (t0 + dur - te) / 0.3);
    const d = coneDir(axis, opts.cone, r);
    sink.star({
      t0: te, life: opts.life * (0.7 + r() * 0.5), tau: opts.tau * (0.85 + r() * 0.3), g: 1,
      p: from, v: mul(d, speed * (0.75 + r() * 0.35) * (0.6 + 0.4 * Math.max(0, ramp))),
      size: opts.size * (0.7 + r() * 0.6), color: opts.color, mod: opts.mod ?? (r() < 0.25 ? 'glitter' : 'none'),
    });
  }
  if (opts.smoke !== false) {
    for (let k = 0; k < Math.max(1, Math.round(dur * 1.5)); k++) {
      sink.puff({ t0: t0 + (k / Math.max(1, dur * 1.5)) * dur, life: 6, tau: 1.5, g: -0.04, p: add(from, mul(axis, height * 0.3)), v: mul(axis, 1.5), size: 0.8 + height * 0.08, growth: 3, color: '#8A8580', opacity: 0.1, kind: 0 });
    }
  }
}

/** Direction of tube `i` of `n` in a cake or fan, tilted in the plane across the audience. */
function tubeDir(c: Ctx, i: number, n: number, spreadDeg: number): Vec3 {
  const { look, inp, r } = c;
  let a: number;
  const half = spreadDeg / 2;
  switch (look.firing) {
    case 'fan': {
      const k = n <= 1 ? 0.5 : i / (n - 1);
      const sweep = Math.floor(i / Math.max(1, Math.min(n, 9)));
      const phase = (i % Math.max(1, Math.min(n, 9))) / Math.max(1, Math.min(n, 9) - 1);
      a = n > 9 ? (sweep % 2 === 0 ? -half + phase * spreadDeg : half - phase * spreadDeg) : -half + k * spreadDeg;
      break;
    }
    case 'zigzag': a = (i % 2 === 0 ? -1 : 1) * half * 0.7; break;
    case 'v': a = (i % 2 === 0 ? -1 : 1) * half * (0.5 + 0.5 * ((i >> 1) % 3) / 2); break;
    case 'random': a = (r() * 2 - 1) * half; break;
    case 'straight':
    default: a = gauss(r) * 2; break;
  }
  const rad = (a * Math.PI) / 180;
  return norm(add(mul(inp.dir, Math.cos(rad)), mul(c.across, Math.sin(rad))));
}

// ── Devices ───────────────────────────────────────────────────────────

function build(inp: PyroBuildInput): Sink {
  const r = rng(inp.seed);
  const sink = new Sink(rng(inp.seed ^ 0x9e3779b9));
  const facing = horizontal(inp.heading);
  const across: Vec3 = [-facing[2], 0, facing[0]];
  const c: Ctx = { sink, r, inp, look: inp.look, across, facing };
  const { look, scale } = inp;
  const cal = Math.max(0.5, inp.caliber);
  const origin: Vec3 = [0, 0, 0];
  const up: Vec3 = [0, 1, 0];
  const dur = Math.max(0.2, inp.duration);

  switch (look.kind) {
    case 'shell':
      shell(c, 0, origin, inp.dir, cal, inp.prefire, getBreakHeight(cal) * scale);
      break;

    case 'rocket': {
      // Motor burn: a bright spark jet climbing to the apogee.
      const apogee = getRocketApogee(cal) * scale;
      const climb = Math.max(0.6, inp.prefire > 0.6 ? inp.prefire : 1.6 + cal * 0.15);
      const to = mul(inp.dir, apogee);
      const v0 = launchVelocity(origin, to, 6, 0.2, inp.wind, climb);
      sink.star({ t0: 0, life: climb, tau: 6, g: 0.2, p: origin, v: v0, size: 0.7, color: '#FFE2A8', tail: 'charcoal', tailLife: 0.8 });
      sink.star({ t0: 0, life: climb, tau: 6, g: 0.2, p: origin, v: v0, size: 0, color: '#FFE2A8', tail: 'comet', tailLife: 0.25, noHead: true });
      burst(c, climb, to, mul(velocityAt(v0, 6, 0.2, inp.wind, climb), 0.2), cal);
      break;
    }

    case 'mine': {
      const h = inp.height ?? getBreakHeight(cal) * 0.45 * scale;
      const n = count(Math.max(12, getStarCount(cal) * 0.35), inp.density);
      mine(c, 0, origin, inp.dir, h, n, { cone: look.shape === 'comet' ? 0.12 : 0.22 });
      break;
    }

    case 'comet': {
      const h = inp.height ?? getBreakHeight(cal) * 0.6 * scale;
      if (look.shape === 'smoke') {
        // Daytime smoke comet: a thick coloured smoke trail.
        const speed = speedForApex(h, 2.2);
        const life = apexTime(speed, 2.2);
        const v = mul(inp.dir, speed);
        for (let i = 0; i < count(60, Math.max(0.5, inp.density)); i++) {
          const te = (i / 60) * life;
          sink.puff({ t0: te, life: 12, tau: 1.5, g: -0.01, p: positionAt(origin, v, 2.2, 1, inp.wind, te), v: [0, 0.3, 0], size: 0.6, growth: 5, color: look.color, opacity: 0.45, kind: 0, fadeIn: 0.05 });
        }
        break;
      }
      if (look.variant === 'falling' || inp.dir[1] < -0.2) {
        mine(c, 0, add(origin, [0, h, 0]), [0, -1, 0], 0.01, 1);
      } else {
        mine(c, 0, origin, inp.dir, h, 1, { comet: true });
      }
      break;
    }

    case 'candle': {
      const shots = Math.max(1, Math.min(40, look.shots));
      const h = inp.height ?? getBreakHeight(Math.min(cal, 2)) * scale;
      const step = Math.min(1.2, Math.max(0.25, dur / shots));
      for (let i = 0; i < shots; i++) {
        const color = starColor(c, i);
        if (look.shot === 'mine') mine(c, i * step, origin, inp.dir, h * 0.8, count(12, inp.density), { cone: 0.18, color, smoke: i % 3 === 0 });
        else mine(c, i * step, origin, inp.dir, h, 1, { comet: true, color, smoke: i % 3 === 0, size: 0.8 + cal * 0.25 });
      }
      break;
    }

    case 'cake': {
      const shots = Math.max(1, Math.min(150, look.shots));
      const shotCal = Math.min(cal, 3);
      const step = shots > 1 ? Math.max(0.05, dur / shots) : 0;
      const lift = getLiftTime(shotCal);
      const h = inp.height ? Math.min(inp.height, getBreakHeight(shotCal) * 1.4 * scale) : getBreakHeight(shotCal) * scale;
      const spread = look.firing === 'fan' ? 70 : look.firing === 'v' ? 50 : 40;
      const perShot = 1 / Math.max(1, Math.sqrt(shots / 8));
      for (let i = 0; i < shots; i++) {
        const t = i * step;
        const d = tubeDir(c, i, shots, spread);
        const color = starColor(c, i);
        const smoke = i % 4 === 0;
        if (look.shot === 'comet') mine(c, t, origin, d, h * 0.9, 1, { comet: true, color, smoke });
        else if (look.shot === 'mine') mine(c, t, origin, d, h * 0.6, count(18, inp.density), { cone: 0.16, color, smoke });
        else shell(c, t, origin, d, shotCal, lift, h, { countScale: perShot, smoke, tail: look.risingTail, color: look.palette ? color : undefined });
      }
      break;
    }

    case 'fan': {
      const n = look.shots > 1 ? Math.min(15, look.shots) : 7;
      const h = inp.height ?? getBreakHeight(cal) * 0.5 * scale;
      const wide = look.variant === 'wide' ? 160 : 90;
      const saveFiring = look.firing;
      c.look = { ...look, firing: 'fan' };
      for (let i = 0; i < n; i++) mine(c, i * 0.05, origin, tubeDir(c, i, n, wide), h, 1, { comet: true, smoke: i === 0 });
      c.look = { ...look, firing: saveFiring };
      break;
    }

    case 'gerb':
      spray(c, 0, dur, origin, inp.dir, inp.height ?? Math.max(3, Math.min(15, cal * 3)) * scale, {
        rate: 320, cone: 0.16, tau: 0.35, life: 1.1, size: 0.16, color: look.color, mod: look.mod === 'none' ? undefined : look.mod,
      });
      break;

    case 'coldspark':
      spray(c, 0, dur, origin, up, inp.height ?? 4, {
        rate: 260, cone: 0.07, tau: 0.3, life: 0.7, size: 0.1, color: look.color === '#FFB848' ? '#FFE9C0' : look.color, smoke: false,
      });
      break;

    case 'waterfall': {
      const top = Math.max(4, Math.min(12, inp.height ?? 6));
      const width = Math.max(6, (inp.height ?? 6) * 1.5);
      const n = Math.min(6000, count(30 * width * dur, inp.density));
      for (let i = 0; i < n; i++) {
        const x = (r() - 0.5) * width;
        const te = (i / n) * dur;
        sink.star({ t0: te, life: top / 5 + 0.6 + r() * 0.5, tau: 0.6, g: 1, p: add([0, top, 0], mul(across, x)), v: [gauss(r) * 0.4, -0.5 - r(), gauss(r) * 0.4], size: 0.14, color: look.color, mod: r() < 0.3 ? 'glitter' : 'none' });
      }
      break;
    }

    case 'girandola': {
      const h = inp.height ?? 30 * scale;
      const rise = Math.max(2, dur);
      const n = Math.min(5000, count(260 * rise, inp.density));
      const radius = 1.6;
      for (let i = 0; i < n; i++) {
        const te = (i / n) * rise;
        const k = te / rise;
        const cy = h * (1 - (1 - k) * (1 - k));
        const a = te * Math.PI * 2 * 3 + (i % 6) * (Math.PI / 3);
        const rim: Vec3 = [radius * Math.cos(a), cy, radius * Math.sin(a)];
        const tangent: Vec3 = [-Math.sin(a), -0.3, Math.cos(a)];
        sink.star({ t0: te, life: 0.8 + r() * 0.4, tau: 0.35, g: 1, p: rim, v: mul(tangent, 9 + r() * 4), size: 0.14, color: i % 3 === 0 ? look.color : '#FFC266' });
      }
      burst(c, rise, [0, h, 0], [0, 0, 0], Math.min(cal, 3), { countScale: 0.5 });
      break;
    }

    case 'setpiece': {
      const text = (inp.text ?? '').toUpperCase().slice(0, 16);
      const cell = 0.55 * scale;
      const lances: [number, number][] = [];
      if (text) {
        let x0 = 0;
        for (const ch of text) {
          const g = FONT[ch];
          if (g) for (let k = 0; k < 15; k++) if (g[k] === '1') lances.push([x0 + (k % 3), 4 - Math.floor(k / 3)]);
          x0 += 4;
        }
      } else {
        for (let k = 0; k < 24; k++) lances.push([k % 12, k < 12 ? 0 : 4]);
        for (let k = 1; k < 4; k++) lances.push([0, k], [11, k]);
      }
      const maxX = Math.max(...lances.map(l => l[0]), 1);
      lances.forEach(([lx, ly], i) => {
        const p = add(mul(across, (lx - maxX / 2) * cell), [0, 1.5 + ly * cell, 0]);
        const fuse = (lx / maxX) * 0.8;
        sink.star({ t0: fuse, life: Math.max(1, dur - fuse), tau: 50, g: 0, p, v: [0, 0, 0], size: 0.32 * scale, color: look.color, mod: 'glitter' });
        if (i % 4 === 0) sink.puff({ t0: fuse, life: Math.max(2, dur), tau: 2, g: -0.05, p, v: [0, 0.6, 0], size: 0.5, growth: 4, color: '#8A8580', opacity: 0.08, kind: 0 });
      });
      break;
    }

    case 'flare': {
      const strobe = look.mod === 'strobe';
      sink.star({ t0: 0, life: dur, tau: 50, g: 0, p: [0, 0.6, 0], v: [0, 0, 0], size: 1.6, color: look.color, mod: strobe ? 'strobe' : 'glitter' });
      sink.star({ t0: 0, life: dur, tau: 50, g: 0, p: [0, 0.6, 0], v: [0, 0, 0], size: 5, color: look.color, flash: true, mod: strobe ? 'strobe' : 'none' });
      for (let k = 0; k < Math.max(2, Math.round(dur * 2)); k++) {
        sink.puff({ t0: (k / Math.max(2, dur * 2)) * dur, life: 8, tau: 2, g: -0.06, p: [0, 1, 0], v: [0, 1, 0], size: 0.8, growth: 4, color: look.color, opacity: 0.08, kind: 0 });
      }
      sink.flashes.push({ t: 0, pos: [0, 1, 0], color: look.color, power: 0.3 });
      break;
    }

    case 'flash': {
      const fireball = look.variant === 'fireball';
      const h = Math.min(inp.height ?? 6, 12);
      sink.star({ t0: 0, life: 0.25, tau: 1, g: 0, p: [0, 1.5, 0], v: [0, 0, 0], size: 10 + h, color: fireball ? '#FF8A30' : '#FFFFFF', flash: true });
      for (let i = 0; i < count(90, inp.density); i++) {
        const d = coneDir(up, 0.9, r);
        sink.star({ t0: r() * 0.03, life: 0.5 + r() * 0.5, tau: 0.25, g: 1, p: [0, 0.5, 0], v: mul(d, 20 + r() * 20), size: 0.12, color: '#FFF4D0', mod: look.mod === 'crackle' ? 'crackle' : 'none' });
      }
      smokeCloud(c, 0, [0, h * 0.4, 0], h, 6, '#9A9590', 0.22);
      sink.flashes.push({ t: 0, pos: [0, 2, 0], color: '#FFFFFF', power: 1.5 });
      break;
    }

    case 'confetti': {
      const h = inp.height ?? 9;
      const speed = speedForApex(h, 0.35, 1);
      const colors = look.palette ?? [look.color, '#FFFFFF'];
      for (let i = 0; i < count(700, inp.density); i++) {
        const d = coneDir(inp.dir, 0.3, r);
        sink.puff({ t0: r() * 0.15, life: 4 + h / 2 + r() * 3, tau: 0.35 + r() * 0.1, g: 1, p: origin, v: mul(d, speed * (0.7 + r() * 0.5)), size: 0.09, growth: 1, color: colors[i % colors.length], opacity: 1, kind: 1, fadeIn: 0.01 });
      }
      sink.puff({ t0: 0, life: 3, tau: 0.6, g: -0.05, p: origin, v: mul(inp.dir, 6), size: 1, growth: 3, color: '#DDDDDD', opacity: 0.25, kind: 0, fadeIn: 0.02 });
      break;
    }

    case 'fog': case 'haze': {
      const haze = look.kind === 'haze';
      const n = Math.min(240, Math.max(4, Math.round(dur * (haze ? 1.2 : 3))));
      for (let i = 0; i < n; i++) {
        const d = norm(add(c.facing, mul(across, (r() - 0.5) * 1.6)));
        sink.puff({
          t0: (i / n) * dur, life: haze ? 24 : 14, tau: 3, g: haze ? -0.01 : 0,
          p: [0, haze ? 1.5 : 0.4, 0], v: add(mul(d, haze ? 1 : 2.2), [0, haze ? 0.3 : 0, 0]),
          size: haze ? 4 : 1.6, growth: haze ? 3.5 : 4, color: '#C9CDD2', opacity: haze ? 0.06 : 0.2, kind: 0, fadeIn: 1,
        });
      }
      break;
    }

    case 'snow': {
      const w = 10;
      const n = Math.min(3000, count(70 * dur, inp.density));
      for (let i = 0; i < n; i++) {
        sink.puff({ t0: (i / n) * dur, life: 9, tau: 0.12, g: 1, p: [(r() - 0.5) * w, 8 + r() * 2, (r() - 0.5) * w], v: [0, 0, 0], size: 0.06, growth: 1, color: '#FFFFFF', opacity: 0.9, kind: 3, fadeIn: 0.3 });
      }
      break;
    }

    case 'bubbles': {
      const n = Math.min(1200, count(18 * dur, inp.density));
      for (let i = 0; i < n; i++) {
        const d = coneDir(norm(add(c.facing, [0, 0.8, 0])), 0.6, r);
        sink.puff({ t0: (i / n) * dur, life: 6 + r() * 3, tau: 0.9, g: -0.015, p: [0, 1.5, 0], v: mul(d, 2 + r() * 2), size: 0.12 + r() * 0.18, growth: 1, color: '#BFE6FF', opacity: 0.6, kind: 2, fadeIn: 0.1 });
      }
      break;
    }

    case 'drone': {
      const h = inp.height ?? 60 * scale;
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        sink.star({ t0: 0, life: dur, tau: 50, g: 0, p: add(add(mul(across, Math.cos(a) * 12), [0, h + Math.sin(a) * 12, 0]), [0, 0, 0]), v: [0, 0, 0], size: 0.5, color: look.color, mod: 'none' });
      }
      break;
    }
  }
  return sink;
}

// ── Public ────────────────────────────────────────────────────────────

/** Build the particles of one cue. Deterministic for a given input. */
export function buildPyro(inp: PyroBuildInput, maxParticles = 60000): PyroBatch {
  let sink = build(inp);
  let n = (sink.heads.length + sink.tailed.length) / GLOW_STRIDE + sink.matte.length / MATTE_STRIDE;
  if (n > maxParticles && inp.density > 0.05) {
    sink = build({ ...inp, density: inp.density * (maxParticles / n) * 0.95 });
    n = (sink.heads.length + sink.tailed.length) / GLOW_STRIDE + sink.matte.length / MATTE_STRIDE;
  }
  return {
    heads: new Float32Array(sink.heads),
    tailed: new Float32Array(sink.tailed),
    matte: new Float32Array(sink.matte),
    span: sink.span,
    flashes: sink.flashes,
    count: n,
  };
}

const estimateCache = new Map<string, { span: number; count: number }>();

/**
 * How long the cue stays visible and roughly how many particles it has at
 * full density, without keeping its particles (a sparse build, cached).
 */
export function pyroEstimate(inp: PyroBuildInput, key: string): { span: number; count: number } {
  const hit = estimateCache.get(key);
  if (hit) return hit;
  const d = 0.1;
  const sink = build({ ...inp, density: d });
  const n = (sink.heads.length + sink.tailed.length) / GLOW_STRIDE + sink.matte.length / MATTE_STRIDE;
  const est = { span: sink.span, count: Math.round(n / d) };
  if (estimateCache.size > 5000) estimateCache.clear();
  estimateCache.set(key, est);
  return est;
}
