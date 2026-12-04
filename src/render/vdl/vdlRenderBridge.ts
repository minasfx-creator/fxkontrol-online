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
  /** Structured cake description (rowSpecs, body firing pattern). */
  cakeDescription?: {
    declaredRowCount?: number;
    bodyFiringPattern?: string;
    rowSpecs?: Array<{
      rows: number[];
      firing: {
        pattern?: string;
        delayMs?: number;
        durationMs?: number;
        parallel?: boolean;
        tubeLabels?: string[];
      } | null;
    }>;
  } | null;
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
//
// Two-layer model:
//   1. Legacy aggregate axes (spread/speed/lifetime/brightness/size) —
//      preserved for consumers that read a single "global feel".
//   2. Typed per-property axes (stars/height/trail*/tip*/droopy/uniformity)
//      — each `AdjustmentKind` writes to exactly one dedicated field so
//      renderers can wire the RIGHT property (e.g. `trailLength` scales
//      trail texture UV, not spark size).
//
// `resolvePartAdjustment(mult, part)` composes the aggregate + relevant
// typed slice into a per-part view (base/tail/tip/mine/petal) that
// `ShellBurstVdlOverlay`, `CakeShotModifiers`, and `CometEffect` can
// consume without knowing about the internal kind list.
export interface AdjustmentMultipliers {
  // Aggregate axes (back-compat)
  spread: number;
  speed: number;
  lifetime: number;
  brightness: number;
  size: number;
  // Typed per-property axes — 1:1 with AdjustmentKind
  stars: number;            // dense/sparse → particle count
  height: number;           // high/low → break apex / cake HTM
  trailBrightness: number;  // bright trail / dim trail
  trailLength: number;      // long trail / short trail
  trailThickness: number;   // thick / thin trail
  tipBrightness: number;    // bright tip / dim tip → star tip only
  droopy: number;           // gerb/fountain hang time (part-scoped to tail)
  /** >1 = ragged, <1 = uniform, 1 = neutral. Consumers use as jitter mul. */
  uniformity: number;
}

const NEUTRAL: AdjustmentMultipliers = {
  spread: 1, speed: 1, lifetime: 1, brightness: 1, size: 1,
  stars: 1, height: 1,
  trailBrightness: 1, trailLength: 1, trailThickness: 1,
  tipBrightness: 1, droopy: 1, uniformity: 1,
};
// Each ±1 intensity step nudges the target axis by ±12% (clamped to sensible bounds).
const STEP = 0.12;

export function resolveAdjustments(parsed: VdlParsedLike): AdjustmentMultipliers {
  if (!isEnabled('r_vdl_adjustments')) return { ...NEUTRAL };
  const acc: AdjustmentMultipliers = { ...NEUTRAL };
  for (const adj of parsed.typedAdjustments ?? []) {
    const factor = 1 + STEP * Math.max(-3, Math.min(3, adj.intensity));
    switch (adj.kind) {
      // ── Aggregate-only axes ──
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
        acc.lifetime *= factor;
        break;
      case 'brightness':
      case 'intensity':
        acc.brightness *= factor;
        break;
      case 'size':
        acc.size *= factor;
        break;

      // ── Typed axes: write dedicated field + gentle aggregate hint ──
      case 'stars':            // dense/sparse → count (primary) + mass hint (size)
        acc.stars *= factor;
        acc.size *= 1 + (factor - 1) * 0.35;
        break;
      case 'height':           // apex/HTM
        acc.height *= factor;
        acc.size *= 1 + (factor - 1) * 0.15;
        break;
      case 'trailBrightness':
        acc.trailBrightness *= factor;
        acc.brightness *= 1 + (factor - 1) * 0.4;
        break;
      case 'trailLength':
        acc.trailLength *= factor;
        acc.lifetime *= 1 + (factor - 1) * 0.3;
        break;
      case 'trailThickness':
        acc.trailThickness *= factor;
        acc.size *= 1 + (factor - 1) * 0.25;
        break;
      case 'tipBrightness':
        acc.tipBrightness *= factor;
        acc.brightness *= 1 + (factor - 1) * 0.25;
        break;
      case 'droopy':           // gerb/fountain hang time → scoped lifetime
        acc.droopy *= factor;
        acc.lifetime *= 1 + (factor - 1) * 0.6;
        break;

      // ── Break-uniformity axis ──
      case 'ragged':
        acc.uniformity *= factor;
        acc.spread *= 1 + (factor - 1) * 0.5;
        break;
      case 'uniform':
        acc.uniformity *= 1 / factor;
        acc.spread *= 1 / (1 + (factor - 1) * 0.5);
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
  acc.stars = clamp(acc.stars, 0.4, 3);
  acc.height = clamp(acc.height, 0.4, 2.5);
  acc.trailBrightness = clamp(acc.trailBrightness, 0.4, 3);
  acc.trailLength = clamp(acc.trailLength, 0.3, 3);
  acc.trailThickness = clamp(acc.trailThickness, 0.3, 3);
  acc.tipBrightness = clamp(acc.tipBrightness, 0.4, 3);
  acc.droopy = clamp(acc.droopy, 0.5, 2.5);
  acc.uniformity = clamp(acc.uniformity, 0.4, 2);
  return acc;
}

// ── Per-part view ──
export type EffectPart = 'base' | 'tail' | 'tip' | 'mine' | 'petal';

export interface PartAdjustment {
  spread: number;
  speed: number;
  lifetime: number;
  brightness: number;
  size: number;
  count: number; // particle count multiplier
}

/**
 * Compose a per-part multiplier view for a specific effect component.
 * Base always contributes; typed slices apply where meaningful for the part.
 */
export function resolvePartAdjustment(
  mult: AdjustmentMultipliers,
  part: EffectPart,
): PartAdjustment {
  const base: PartAdjustment = {
    spread: mult.spread,
    speed: mult.speed,
    lifetime: mult.lifetime,
    brightness: mult.brightness,
    size: mult.size,
    count: mult.stars,
  };
  switch (part) {
    case 'tail':
      return {
        ...base,
        brightness: base.brightness * mult.trailBrightness,
        lifetime: base.lifetime * mult.trailLength * mult.droopy,
        size: base.size * mult.trailThickness,
      };
    case 'tip':
      return {
        ...base,
        brightness: base.brightness * mult.tipBrightness,
      };
    case 'mine':
      // Mines: spread + apex height dominate; break-uniformity applies.
      return {
        ...base,
        spread: base.spread * mult.uniformity,
        size: base.size * mult.height,
      };
    case 'petal':
      return {
        ...base,
        spread: base.spread * mult.uniformity,
      };
    case 'base':
    default:
      return base;
  }
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

// ── Unified bridge entry point ──
export interface CakeRowPlan {
  rowIndex: number; // 0-based
  pattern: string; // '' when unspecified
  delayMs: number; // -1 when unspecified
  durationMs: number; // -1 when unspecified
  parallel: boolean;
  tubeLabels: string[];
}

export interface VdlRenderPlan {
  tubes: TubeOffset[];
  cake: CakeSegmentPlan[];
  chain: ChainStep[];
  adjustments: AdjustmentMultipliers;
  withModifiers: NonNullable<VdlParsedLike['withModifiers']>;
  exactTubes: NonNullable<VdlParsedLike['exactTubes']>;
  /** Per-row firing plan derived from cakeDescription.rowSpecs. Empty when absent. */
  rowPlans: CakeRowPlan[];
  active: boolean;
}

function resolveRowPlans(parsed: VdlParsedLike): CakeRowPlan[] {
  const desc = parsed.cakeDescription;
  if (!desc || !desc.rowSpecs || desc.rowSpecs.length === 0) return [];
  const bodyPattern = (desc.bodyFiringPattern ?? '').trim();
  const out: CakeRowPlan[] = [];
  for (const spec of desc.rowSpecs) {
    const rows = Array.isArray(spec.rows) ? spec.rows : [];
    const f = spec.firing;
    for (const r of rows) {
      const rowIndex = Math.max(0, (r | 0) - 1);
      out.push({
        rowIndex,
        pattern: (f?.pattern ?? bodyPattern ?? '').trim(),
        delayMs: typeof f?.delayMs === 'number' ? f.delayMs : -1,
        durationMs: typeof f?.durationMs === 'number' ? f.durationMs : -1,
        parallel: !!f?.parallel,
        tubeLabels: Array.isArray(f?.tubeLabels) ? f!.tubeLabels : [],
      });
    }
  }
  out.sort((a, b) => a.rowIndex - b.rowIndex);
  return out;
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
      rowPlans: [],
      active: false,
    };
  }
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
    rowPlans: resolveRowPlans(normalized),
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
