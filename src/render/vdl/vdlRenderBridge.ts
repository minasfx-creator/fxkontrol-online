/**
 * VDL → Renderer Bridge v1
 *
 * Pure translation layer that turns semantic VDL parser output into
 * renderer-friendly primitives (angular offsets, per-segment timelines,
 * chain schedules, adjustment multipliers).
 *
 * Consumers: ShellBurst, CakeRenderer, MineEffect, CometEffect.
 * No renderer imports here — keeps the module tree-shake-friendly and testable.
 *
 * Flags: r_vdl_render_bridge_v1 (master), subflags r_vdl_firing_patterns,
 * r_vdl_cake_segments, r_vdl_chains_visual, r_vdl_adjustments.
 */
import { isEnabled } from '@/lib/featureFlags';
import { toTypedAdjustments } from '@/lib/vdlAdjustments';

// ── Minimal input types (structurally-typed to avoid tight coupling) ──
export interface VdlParsedLike {
  /** Preferred multi-row pattern list. */
  firingPatterns?: string[];
  /** Parser-native singular field — auto-promoted to firingPatterns[0]. */
  firingPattern?: string;
  fanAngleDeg?: number;
  htmOverride?: number;
  cakeSegments?: Array<{
    body?: string;
    htm?: number;
    dur?: number;
    lftOverride?: number;
    dlyOverride?: number;
  }>;
  exactTubes?: Array<{ angleDeg: number; delayMs: number; label?: string }>;
  withModifiers?: Array<{
    kind: 'mine' | 'bouquet' | 'petal' | 'tail' | 'mixedStars';
    color?: string;
    shape?: string;
  }>;
  isChain?: boolean;
  chainCount?: number;
  chainEffects?: string[];
  chainDelays?: number[];
  /** Preferred typed adjustment list. */
  typedAdjustments?: Array<{
    kind: string; // e.g. 'spread' | 'speed' | 'lifetime' | ...
    intensity: number; // -3..+3
  }>;
  /** Parser-native raw adjective list — auto-typed via toTypedAdjustments(). */
  adjustments?: string[];
  /** Optional hints for tubeCount inference. */
  shotCount?: number;
  cakeRows?: number;
  /** Passthrough hints (renderer may use directly). */
  angleOffset?: number;
  noTrail?: boolean;
  cakeDuration?: number;
}

// ── Firing pattern → angular offsets (radians relative to +Y) ──
// Coverage: STR/STL (straight), FN* (fan), TRI (3-5-3), BL/BR (block), VSS (V-symmetric).
const FAN_DEFAULT = (Math.PI / 180) * 45;

export interface TubeOffset {
  index: number;
  angleRad: number;
  delayMs: number;
}

export function resolveFiringOffsets(
  pattern: string | undefined,
  tubeCount: number,
  fanAngleDeg = 45,
  spacingMs = 80,
): TubeOffset[] {
  const N = Math.max(1, tubeCount | 0);
  const out: TubeOffset[] = [];
  if (!pattern || !isEnabled('r_vdl_firing_patterns')) {
    for (let i = 0; i < N; i++) out.push({ index: i, angleRad: 0, delayMs: 0 });
    return out;
  }
  const key = pattern.toUpperCase();
  const fan = (Math.PI / 180) * (fanAngleDeg || 45);

  if (key === 'STR' || key === 'STT') {
    for (let i = 0; i < N; i++) out.push({ index: i, angleRad: 0, delayMs: i * spacingMs });
    return out;
  }
  if (key === 'STL' || key.startsWith('AL') || key.startsWith('BL')) {
    for (let i = 0; i < N; i++)
      out.push({ index: i, angleRad: N === 1 ? 0 : -fan / 2 + (fan * i) / (N - 1), delayMs: i * spacingMs });
    return out;
  }
  if (key.startsWith('AR') || key.startsWith('BR')) {
    for (let i = 0; i < N; i++)
      out.push({ index: i, angleRad: N === 1 ? 0 : fan / 2 - (fan * i) / (N - 1), delayMs: i * spacingMs });
    return out;
  }
  if (key.startsWith('FN')) {
    for (let i = 0; i < N; i++) {
      const t = N === 1 ? 0.5 : i / (N - 1);
      out.push({ index: i, angleRad: -fan / 2 + fan * t, delayMs: 0 });
    }
    return out;
  }
  if (key === 'TRI' || key === 'TRX' || key === 'TRS') {
    // Symmetric V (3-5-3 style): map to two arcs meeting at center
    for (let i = 0; i < N; i++) {
      const t = N === 1 ? 0 : (i / (N - 1)) * 2 - 1; // -1..+1
      const a = Math.sign(t) * (fan / 2) * Math.abs(t);
      out.push({ index: i, angleRad: a, delayMs: Math.abs(i - Math.floor(N / 2)) * spacingMs });
    }
    return out;
  }
  if (key === 'VST' || key === 'VSS') {
    // Symmetric fan from center outwards
    const half = Math.floor(N / 2);
    for (let i = 0; i < N; i++) {
      const d = i - half;
      out.push({ index: i, angleRad: (fan / (Math.max(1, half))) * d * 0.5, delayMs: Math.abs(d) * spacingMs });
    }
    return out;
  }
  // Default: uniform fan
  for (let i = 0; i < N; i++) {
    const t = N === 1 ? 0.5 : i / (N - 1);
    out.push({ index: i, angleRad: -FAN_DEFAULT / 2 + FAN_DEFAULT * t, delayMs: i * spacingMs });
  }
  return out;
}

// ── Cake segments → renderer timeline ──
export interface CakeSegmentPlan {
  index: number;
  startMs: number;
  durationMs: number;
  htm: number; // meters (0 = inherit)
  body: string;
}

export function resolveCakeTimeline(parsed: VdlParsedLike, defaultHtm = 0): CakeSegmentPlan[] {
  if (!isEnabled('r_vdl_cake_segments')) return [];
  const segs = parsed.cakeSegments ?? [];
  const out: CakeSegmentPlan[] = [];
  let cursor = 0;
  segs.forEach((s, i) => {
    const dur = Math.max(0, (s.dur ?? 0) * 1000);
    const delay = (s.dlyOverride ?? 0) * 1000;
    cursor += Math.max(0, delay);
    out.push({
      index: i,
      startMs: cursor,
      durationMs: dur || 500,
      htm: s.htm ?? parsed.htmOverride ?? defaultHtm,
      body: s.body ?? '',
    });
    cursor += dur || 500;
  });
  return out;
}

// ── Chain schedule ──
export interface ChainStep {
  index: number;
  effectId: string;
  delayMs: number;
}

export function resolveChainSchedule(parsed: VdlParsedLike): ChainStep[] {
  if (!isEnabled('r_vdl_chains_visual') || !parsed.isChain) return [];
  const N = Math.max(1, parsed.chainCount ?? parsed.chainEffects?.length ?? 10);
  const effects = parsed.chainEffects ?? [];
  const delays = parsed.chainDelays ?? [];
  const out: ChainStep[] = [];
  let cursor = 0;
  for (let i = 0; i < N; i++) {
    cursor += (delays[i] ?? delays[delays.length - 1] ?? 0) * 1000;
    out.push({ index: i, effectId: effects[i] ?? effects[effects.length - 1] ?? '', delayMs: cursor });
  }
  return out;
}

// ── Adjustments → multipliers on physical params ──
export interface AdjustmentMultipliers {
  spread: number;
  speed: number;
  lifetime: number;
  brightness: number;
  size: number;
}

const NEUTRAL: AdjustmentMultipliers = { spread: 1, speed: 1, lifetime: 1, brightness: 1, size: 1 };
// Each ±1 intensity step nudges the target axis by ±12% (clamped to sensible bounds).
const STEP = 0.12;

export function resolveAdjustments(parsed: VdlParsedLike): AdjustmentMultipliers {
  if (!isEnabled('r_vdl_adjustments')) return { ...NEUTRAL };
  const acc: AdjustmentMultipliers = { ...NEUTRAL };
  for (const adj of parsed.typedAdjustments ?? []) {
    const factor = 1 + STEP * Math.max(-3, Math.min(3, adj.intensity));
    switch (adj.kind) {
      case 'spread':
      case 'width':
        acc.spread *= factor;
        break;
      case 'speed':
      case 'velocity':
        acc.speed *= factor;
        break;
      case 'lifetime':
      case 'duration':
      case 'droopy':          // gerb/fountain hang time → lifetime
        acc.lifetime *= factor;
        break;
      case 'brightness':
      case 'intensity':
      case 'trailBrightness': // tail glow
      case 'tipBrightness':   // star tip glow
        acc.brightness *= factor;
        break;
      case 'size':
      case 'height':
      case 'stars':           // dense/sparse → visual mass proxy
      case 'trailThickness':  // thick/thin trail → size
      case 'trailLength':     // long/short trail → size proxy
        acc.size *= factor;
        break;
      case 'ragged':          // uneven break → slight extra spread
        acc.spread *= factor;
        break;
      case 'uniform':         // regular break → slight tightening (invert)
        acc.spread *= 1 / factor;
        break;
      default:
        // Unknown adjectives fall back to spread — matches Finale 3D "loose" tuning.
        acc.spread *= factor;
    }
  }
  // Clamp
  acc.spread = clamp(acc.spread, 0.4, 2.5);
  acc.speed = clamp(acc.speed, 0.4, 2.5);
  acc.lifetime = clamp(acc.lifetime, 0.4, 2.5);
  acc.brightness = clamp(acc.brightness, 0.4, 3);
  acc.size = clamp(acc.size, 0.4, 2.5);
  return acc;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

// ── Unified bridge entry point ──
export interface VdlRenderPlan {
  tubes: TubeOffset[];
  cake: CakeSegmentPlan[];
  chain: ChainStep[];
  adjustments: AdjustmentMultipliers;
  withModifiers: NonNullable<VdlParsedLike['withModifiers']>;
  /**
   * Per-tube overrides from VDL exact-simulation syntax (`.../CAK`).
   * When present, renderers should prefer this over `tubes[]` for cakes.
   */
  exactTubes: NonNullable<VdlParsedLike['exactTubes']>;
  active: boolean;
}

export function buildVdlRenderPlan(parsed: VdlParsedLike, tubeCount = 1): VdlRenderPlan {
  const active = isEnabled('r_vdl_render_bridge_v1');
  if (!active) {
    return {
      tubes: [],
      cake: [],
      chain: [],
      adjustments: { ...NEUTRAL },
      withModifiers: [],
      exactTubes: [],
      active: false,
    };
  }
  // Normalize dual-shape fields — parser emits singular `firingPattern`
  // and raw `adjustments[]`; older callers use plural/typed variants.
  const primaryPattern = parsed.firingPatterns?.[0] ?? parsed.firingPattern;
  const normalized: VdlParsedLike =
    parsed.typedAdjustments || !parsed.adjustments?.length
      ? parsed
      : { ...parsed, typedAdjustments: toTypedAdjustments(parsed.adjustments) };
  const effectiveTubes = Math.max(1, tubeCount | 0);
  return {
    tubes: resolveFiringOffsets(primaryPattern, effectiveTubes, parsed.fanAngleDeg),
    cake: resolveCakeTimeline(normalized),
    chain: resolveChainSchedule(normalized),
    adjustments: resolveAdjustments(normalized),
    withModifiers: parsed.withModifiers ?? [],
    exactTubes: parsed.exactTubes ?? [],
    active: true,
  };
}

/**
 * Convenience adapter — accepts a raw parser `VDLResult`-shaped object and
 * infers tubeCount from `shotCount`/`cakeRows` so renderers can call it
 * with a single argument.
 */
export function buildVdlRenderPlanFromParsed(parsed: VdlParsedLike): VdlRenderPlan {
  const tubes = Math.max(
    1,
    parsed.shotCount ??
      (parsed.cakeSegments && parsed.cakeSegments.length) ??
      (parsed.exactTubes && parsed.exactTubes.length) ??
      1,
  );
  return buildVdlRenderPlan(parsed, tubes);
}
