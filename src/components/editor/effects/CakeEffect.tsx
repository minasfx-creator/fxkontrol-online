import { useMemo } from 'react';
import * as THREE from 'three';
import { getBreakHeight, getMortarVelocity, GRAVITY, getStarLifetime, getCakeParticlesPerShot, getParticleSize, getBreakSpeed } from '@/lib/pyroPhysics';
import { getThreeBlending } from '@/lib/niagaraBlenderRules';
import { resolveCakeShotPresetProps } from '@/data/finalePresets';
import { computeRowFiring, normalizeFiringPattern } from '@/lib/vdlFiringPatterns';
import { isEnabled } from '@/lib/featureFlags';

// ═══════════════════════════════════════════════════════════════════════
// Finale 3D Firing Pattern System
// ═══════════════════════════════════════════════════════════════════════

/** All Finale firing pattern keywords mapped to tube angles and firing order */
type FiringPatternKey = 
  | 'str' | 'stl' | 'stt'  // Up sequences
  | 'alr' | 'all' | 'alt'  // Angled left sequences
  | 'arr' | 'arl' | 'art'  // Angled right sequences
  | 'fnr' | 'fnl' | 'fnt'  // Fan sequences
  | 'blr' | 'bll' | 'blt'  // Bookend left
  | 'brr' | 'brl' | 'brt'  // Bookend right
  | 'cto' | 'otc'          // Center-to-outside
  | 'tri' | 'trx' | 'trs'  // W-shape
  | 'vst' | 'vss'          // V-shape
  // Body pattern keywords
  | 'z-shape' | 'x-shape' | 'w-shape' | 'v-shape' | 'c-shape'
  | 'fan' | 'bookend' | 'wipe' | 'angle' | 'regular';

function getPatternAngles(pattern: FiringPatternKey | string, count: number, rowIdx: number = 0): number[] {
  const maxAngle = Math.PI / 4; // 45 degrees max spread
  const angles: number[] = [];
  const p = pattern.toLowerCase() as FiringPatternKey;

  switch (p) {
    // ── Straight Up ──
    case 'str': case 'stl': case 'stt': case 'regular':
      for (let i = 0; i < count; i++) angles.push(0);
      break;

    // ── Angled Left (all tubes angled left) ──
    case 'alr': case 'all': case 'alt':
      for (let i = 0; i < count; i++) angles.push(-maxAngle * 0.7);
      break;

    // ── Angled Right ──
    case 'arr': case 'arl': case 'art': case 'angle':
      for (let i = 0; i < count; i++) angles.push(maxAngle * 0.7);
      break;

    // ── Fan ──
    case 'fnr': case 'fnl': case 'fnt': case 'fan':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        angles.push((t - 0.5) * maxAngle * 2);
      }
      break;

    // ── Bookend Left (left half angled, right half straight) ──
    case 'blr': case 'bll': case 'blt': case 'bookend':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        angles.push(t < 0.5 ? (t - 0.5) * maxAngle * 2 : 0);
      }
      break;

    // ── Bookend Right ──
    case 'brr': case 'brl': case 'brt':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        angles.push(t >= 0.5 ? (t - 0.5) * maxAngle * 2 : 0);
      }
      break;

    // ── Center-to-Outside ──
    case 'cto':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        angles.push((t - 0.5) * maxAngle * 2);
      }
      break;

    // ── Outside-to-Center ──
    case 'otc':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        angles.push((0.5 - t) * maxAngle * 2);
      }
      break;

    // ── W-Shape (3 groups) ──
    case 'tri': case 'trx': case 'trs': case 'w-shape': {
      const third = Math.floor(count / 3);
      for (let i = 0; i < count; i++) {
        if (i < third) {
          const t = third > 1 ? i / (third - 1) : 0.5;
          angles.push((t - 0.5) * maxAngle * -1.5);
        } else if (i < third * 2) {
          const t = third > 1 ? (i - third) / (third - 1) : 0.5;
          angles.push(0);
        } else {
          const t = (count - third * 2) > 1 ? (i - third * 2) / (count - third * 2 - 1) : 0.5;
          angles.push((t - 0.5) * maxAngle * 1.5);
        }
      }
      break;
    }

    // ── V-Shape ──
    case 'vst': case 'vss': case 'v-shape': {
      const half = Math.floor(count / 2);
      for (let i = 0; i < count; i++) {
        if (i < half) {
          const t = half > 0 ? i / half : 0;
          angles.push(-maxAngle * (1 - t));
        } else {
          const t = (count - half) > 0 ? (i - half) / (count - half) : 0;
          angles.push(maxAngle * t);
        }
      }
      break;
    }

    // ── Z-Shape (alternating FNR and FNL per row) ──
    case 'z-shape':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const dir = rowIdx % 2 === 0 ? 1 : -1;
        angles.push((t - 0.5) * maxAngle * 2 * dir);
      }
      break;

    // ── X-Shape (alternating CTO and OTC) ──
    case 'x-shape':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const dir = rowIdx % 2 === 0 ? 1 : -1;
        angles.push((t - 0.5) * maxAngle * 2 * dir);
      }
      break;

    // ── C-Shape (all rows CTO) ──
    case 'c-shape':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        angles.push((t - 0.5) * maxAngle * 2);
      }
      break;

    // ── Wipe (all rows FNR) ──
    case 'wipe':
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        angles.push((t - 0.5) * maxAngle * 2);
      }
      break;

    default:
      for (let i = 0; i < count; i++) angles.push(0);
  }

  return angles;
}

/** Get firing order indices based on pattern */
function getFiringOrder(pattern: FiringPatternKey | string, count: number): number[] {
  const p = pattern.toLowerCase();
  const indices = Array.from({ length: count }, (_, i) => i);

  switch (p) {
    case 'stl': case 'all': case 'fnl': case 'bll': case 'brl':
      return indices.reverse();
    case 'stt': case 'alt': case 'art': case 'fnt': case 'blt': case 'brt': case 'fan':
      return indices; // all at once (handled by delay=0)
    case 'cto': case 'c-shape': {
      const mid = Math.floor(count / 2);
      const result: number[] = [mid];
      for (let d = 1; d <= mid; d++) {
        if (mid - d >= 0) result.push(mid - d);
        if (mid + d < count) result.push(mid + d);
      }
      return result;
    }
    case 'otc': {
      const result: number[] = [];
      let lo = 0, hi = count - 1;
      while (lo <= hi) {
        result.push(lo++);
        if (lo <= hi) result.push(hi--);
      }
      return result;
    }
    default:
      return indices;
  }
}

function isAllAtOnce(pattern: string): boolean {
  const p = pattern.toLowerCase();
  return ['stt', 'alt', 'art', 'fnt', 'blt', 'brt', 'vst', 'fan'].includes(p);
}

// ═══════════════════════════════════════════════════════════════════════
// CakeShot Component
// ═══════════════════════════════════════════════════════════════════════

function CakeShot({
  offset,
  color,
  progress,
  seed,
  angle,
  caliber,
}: {
  offset: [number, number, number];
  color: string;
  progress: number;
  seed: number;
  angle: number;
  caliber: number;
}) {
  const PARTICLES_PER_SHOT = useMemo(() => getCakeParticlesPerShot(caliber), [caliber]);
  const particleVisualSize = useMemo(() => getParticleSize(caliber) * 0.08, [caliber]);
  const breakH = useMemo(() => getBreakHeight(caliber), [caliber]);
  const v0 = useMemo(() => getMortarVelocity(caliber), [caliber]);
  const starLife = useMemo(() => getStarLifetime(caliber), [caliber]);
  const maxRadius = useMemo(() => getBreakSpeed(caliber) * starLife * 0.4, [caliber, starLife]);

  const { velocities, lifetimes } = useMemo(() => {
    const v = new Float32Array(PARTICLES_PER_SHOT * 3);
    const l = new Float32Array(PARTICLES_PER_SHOT);
    const rng = (i: number) => Math.sin(seed * 9999 + i * 7919) * 0.5 + 0.5;
    const breakSpeed = getBreakSpeed(caliber) * 0.75; // realistic proportion for cake shells
    for (let i = 0; i < PARTICLES_PER_SHOT; i++) {
      const theta = rng(i * 2) * Math.PI * 2;
      const phi = Math.acos(2 * rng(i * 2 + 1) - 1);
      const speed = breakSpeed * (0.5 + rng(i * 3) * 0.5);
      v[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      v[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed * 0.9 + 1.0;
      v[i * 3 + 2] = Math.cos(phi) * speed;
      l[i] = starLife * (0.5 + rng(i * 4) * 0.5);
    }
    return { velocities: v, lifetimes: l };
  }, [seed, caliber, starLife]);

  const baseColor = useMemo(() => new THREE.Color(color), [color]);

  // Pre-allocate burst buffers (zero-GC)
  const burstPositions = useMemo(() => new Float32Array(PARTICLES_PER_SHOT * 3), [PARTICLES_PER_SHOT]);
  const burstColors = useMemo(() => new Float32Array(PARTICLES_PER_SHOT * 3), [PARTICLES_PER_SHOT]);

  if (progress <= 0 || progress > 1) return null;

  const liftFraction = 0.25;
  const isLifting = progress < liftFraction;

  if (isLifting) {
    const liftProgress = progress / liftFraction;
    const realY = Math.max(0, liftProgress * breakH);
    const screenBlend = getThreeBlending('screen');
    const lateralX = Math.sin(angle) * liftProgress * breakH;
    return (
      <group position={offset}>
        <mesh position={[lateralX, realY, Math.cos(angle) * liftProgress * 0.3]}>
          <sphereGeometry args={[0.06 + caliber * 0.01, 6, 6]} />
          <meshBasicMaterial color="#FFFFCC" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={false} />
        </mesh>
        {Array.from({ length: 8 }).map((_, j) => {
          const trailY = realY * (1 - j * 0.1);
          const fade = Math.pow(1 - j / 8, 1.8);
          return (
            <mesh key={j} position={[lateralX * (1 - j * 0.05), trailY, 0]}>
              <sphereGeometry args={[0.03 + caliber * 0.005, 4, 4]} />
              <meshBasicMaterial color="#FFCC66" transparent opacity={0.4 * fade} blending={screenBlend.blending} blendEquation={screenBlend.blendEquation} blendSrc={screenBlend.blendSrc as any} blendDst={screenBlend.blendDst as any} depthWrite={false} depthTest={false} />
            </mesh>
          );
        })}
        {progress < 0.04 && (
          <mesh position={[0, 0.15, 0]}>
            <sphereGeometry args={[0.3 + caliber * 0.08, 8, 8]} />
            <meshBasicMaterial color="#FFEEAA" transparent opacity={0.5 * (1 - progress / 0.04)} blending={screenBlend.blending} blendEquation={screenBlend.blendEquation} blendSrc={screenBlend.blendSrc as any} blendDst={screenBlend.blendDst as any} depthWrite={false} depthTest={false} />
          </mesh>
        )}
      </group>
    );
  }

  const burstProgress = (progress - liftFraction) / (1 - liftFraction);
  const t = burstProgress * starLife;
  const positions = burstPositions;
  const colors = burstColors;
  // Caliber-scaled drag: heavier shells = less drag
  const drag = caliber <= 2 ? 0.055 : caliber <= 3 ? 0.045 : caliber <= 4 ? 0.038 : 0.030;
  const burstCenterX = Math.sin(angle) * breakH;
  // Caliber-scaled velocity multiplier
  const velScale = caliber <= 2 ? 0.45 : caliber <= 3 ? 0.50 : caliber <= 4 ? 0.55 : 0.60;

  for (let i = 0; i < PARTICLES_PER_SHOT; i++) {
    const vx = velocities[i * 3], vy = velocities[i * 3 + 1], vz = velocities[i * 3 + 2];
    const life = lifetimes[i];
    const age = burstProgress / life;
    const fade = Math.max(0, 1 - age);
    const dragFactor = Math.exp(-drag * t);

    const px = vx * t * velScale * dragFactor;
    const py = vy * t * velScale * dragFactor + 0.5 * GRAVITY * t * t * 0.4; // 40% gravity (was 25%)
    const pz = vz * t * velScale * dragFactor;
    
    positions[i * 3] = burstCenterX + px;
    positions[i * 3 + 1] = breakH + py;
    positions[i * 3 + 2] = pz;

    // Height extinction
    const dist = Math.sqrt(px * px + py * py + pz * pz);
    const extT = maxRadius > 0 ? Math.max(0, Math.min(1, (dist / maxRadius - 0.7) / 0.3)) : 0;
    const heightExt = 1 - extT;

    const flashPhase = Math.max(0, 1 - burstProgress * 8);
    const sparkle = 0.75 + Math.sin(i * 13 + burstProgress * 25) * 0.25;
    colors[i * 3] = THREE.MathUtils.lerp(baseColor.r, 1.0, flashPhase) * fade * sparkle * heightExt;
    colors[i * 3 + 1] = THREE.MathUtils.lerp(baseColor.g, 0.95, flashPhase) * fade * sparkle * heightExt;
    colors[i * 3 + 2] = THREE.MathUtils.lerp(baseColor.b, 0.7, flashPhase) * fade * sparkle * heightExt;
  }

  return (
    <group position={offset}>
      {burstProgress < 0.08 && (() => {
        const sb = getThreeBlending('screen');
        return (
          <mesh position={[burstCenterX, breakH, 0]}>
            <sphereGeometry args={[0.8 + caliber * 0.3, 12, 12]} />
            <meshBasicMaterial color="#FFFFEE" transparent opacity={0.4 * (1 - burstProgress / 0.08)} blending={sb.blending} blendEquation={sb.blendEquation} blendSrc={sb.blendSrc as any} blendDst={sb.blendDst as any} depthWrite={false} depthTest={false} />
          </mesh>
        );
      })()}
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={particleVisualSize} vertexColors transparent opacity={0.9} depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} sizeAttenuation />
      </points>
    </group>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// VDL `with …` modifier overlays (mine / petal / tail)
// ═══════════════════════════════════════════════════════════════════════

interface WithModifierLite {
  kind: 'mine' | 'bouquet' | 'petal' | 'tail' | 'mixedStars';
  shape?: string;
  color?: string;
  colorName?: string;
  raw?: string;
}

/**
 * Renders per-shot overlays for VDL `with …` modifiers.
 * - **mine**: ground fountain at the pad, sync'd to shot ignition (t≈0..0.18).
 * - **tail**: extra bright ascent trail during lift phase.
 * - **petal**: additional colored ring at burst apex.
 * All scaled by VDL adjustments.size / .brightness / .lifetime.
 */
function CakeShotModifiers({
  offset,
  progress,
  angle,
  caliber,
  modifiers,
  sizeMul,
  brightMul,
  lifeMul,
  fallbackColor,
}: {
  offset: [number, number, number];
  progress: number;
  angle: number;
  caliber: number;
  modifiers: WithModifierLite[];
  sizeMul: number;
  brightMul: number;
  lifeMul: number;
  fallbackColor: string;
}) {
  const screen = useMemo(() => getThreeBlending('screen'), []);
  const breakH = useMemo(() => getBreakHeight(caliber), [caliber]);
  if (progress <= 0 || progress >= 1) return null;

  const liftFraction = 0.25;
  const burstProg = progress < liftFraction ? -1 : (progress - liftFraction) / (1 - liftFraction);

  return (
    <group position={offset}>
      {modifiers.map((mod, idx) => {
        const modColor = mod.color ?? fallbackColor;

        // ── MINE: ground fountain at ignition ──
        if (mod.kind === 'mine' || mod.kind === 'bouquet') {
          const mineWindow = 0.18 * lifeMul;
          if (progress > mineWindow) return null;
          const t = progress / mineWindow;
          const fade = 1 - t;
          const jets = 7;
          const height = (2.4 + caliber * 0.3) * sizeMul * t;
          return (
            <group key={`mine-${idx}`}>
              {Array.from({ length: jets }).map((_, j) => {
                const jAng = (j / jets) * Math.PI * 2;
                const spread = 0.4 + t * 1.2;
                const jx = Math.cos(jAng) * spread;
                const jz = Math.sin(jAng) * spread;
                return (
                  <mesh key={j} position={[jx, height * (0.5 + (j % 3) * 0.15), jz]}>
                    <sphereGeometry args={[0.08 + caliber * 0.02, 5, 5]} />
                    <meshBasicMaterial
                      color={modColor}
                      transparent
                      opacity={Math.min(1, 0.9 * fade * brightMul)}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      depthTest={false}
                    />
                  </mesh>
                );
              })}
              {/* muzzle flash */}
              <mesh position={[0, 0.1, 0]}>
                <sphereGeometry args={[0.35 + caliber * 0.1, 8, 8]} />
                <meshBasicMaterial
                  color="#FFEEAA"
                  transparent
                  opacity={0.6 * fade}
                  blending={screen.blending}
                  blendEquation={screen.blendEquation}
                  blendSrc={screen.blendSrc as any}
                  blendDst={screen.blendDst as any}
                  depthWrite={false}
                  depthTest={false}
                />
              </mesh>
            </group>
          );
        }

        // ── TAIL: extra ascent trail during lift ──
        if (mod.kind === 'tail') {
          if (progress >= liftFraction) return null;
          const lp = progress / liftFraction;
          const y = lp * breakH;
          const lateralX = Math.sin(angle) * lp * breakH;
          const trailLen = 12;
          return (
            <group key={`tail-${idx}`}>
              {Array.from({ length: trailLen }).map((_, j) => {
                const ty = y * (1 - j * 0.075);
                const fade = Math.pow(1 - j / trailLen, 1.6);
                return (
                  <mesh key={j} position={[lateralX * (1 - j * 0.06), ty, 0]}>
                    <sphereGeometry args={[(0.04 + caliber * 0.008) * sizeMul, 4, 4]} />
                    <meshBasicMaterial
                      color={modColor}
                      transparent
                      opacity={Math.min(1, 0.55 * fade * brightMul * lifeMul)}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      depthTest={false}
                    />
                  </mesh>
                );
              })}
            </group>
          );
        }

        // ── PETAL: additional colored ring at burst apex ──
        if (mod.kind === 'petal') {
          if (burstProg < 0 || burstProg > 0.85) return null;
          const ringCount = 18;
          const ringR = (1.2 + caliber * 0.4) * sizeMul * (0.4 + burstProg * 0.8);
          const centerX = Math.sin(angle) * breakH;
          const fade = 1 - burstProg / 0.85;
          const shape = (mod.shape ?? 'ring').toLowerCase();
          const flatten = shape === 'palm' || shape === 'willow' || shape === 'kamuro' ? 0.2 : 1.0;
          return (
            <group key={`petal-${idx}`} position={[centerX, breakH, 0]}>
              {Array.from({ length: ringCount }).map((_, j) => {
                const a = (j / ringCount) * Math.PI * 2;
                const rx = Math.cos(a) * ringR;
                const rz = Math.sin(a) * ringR * flatten;
                return (
                  <mesh key={j} position={[rx, 0, rz]}>
                    <sphereGeometry args={[0.09 + caliber * 0.02, 5, 5]} />
                    <meshBasicMaterial
                      color={modColor}
                      transparent
                      opacity={Math.min(1, 0.85 * fade * brightMul)}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      depthTest={false}
                    />
                  </mesh>
                );
              })}
            </group>
          );
        }

        // mixedStars — handled by main burst color mix, nothing extra here.
        return null;
      })}
    </group>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// Main CakeEffect Component
// ═══════════════════════════════════════════════════════════════════════

/**
 * Cake / Battery Effect: Multi-shot device with Finale 3D firing patterns.
 * Supports all 25 Finale firing pattern keywords + body patterns.
 */
export default function CakeEffect({
  position,
  color,
  progress,
  shotCount = 16,
  pattern = 'regular',
  caliber = 2,
  cakeRows,
  angleOffset = 0,
  formulationId,
  launchHeading = 0,
  launchPitch = 85,
  presetId,
  vdlPlan,
}: {
  position: [number, number, number];
  color: string;
  progress: number;
  shotCount?: number;
  pattern?: string;
  caliber?: number;
  cakeRows?: number;
  angleOffset?: number;
  formulationId?: string;
  launchHeading?: number;
  launchPitch?: number;
  /** Canonical Finale Cake-shot preset id (rev5). Overrides per-shot inner color. */
  presetId?: string;
  /** VDL Render Bridge plan — supplies `adjustments`, `withModifiers`, `exactTubes`, `rowPlans`. */
  vdlPlan?: {
    adjustments?: { size?: number; spread?: number; brightness?: number; lifetime?: number; speed?: number };
    withModifiers?: WithModifierLite[];
    exactTubes?: Array<{ angleDeg: number; delayMs: number; label?: string }>;
    rowPlans?: Array<{
      rowIndex: number;
      pattern: string;
      delayMs: number;    // -1 = unspecified
      durationMs: number; // -1 = unspecified
      parallel: boolean;
      tubeLabels: string[];
    }>;
  };
}) {
  // VDL adjustment multipliers (Wide → spread↑, Fast → speed↑ shortens delay).
  const vdlSpread = vdlPlan?.adjustments?.spread ?? 1;
  const vdlSpeed = vdlPlan?.adjustments?.speed ?? 1;
  const vdlSize = vdlPlan?.adjustments?.size ?? 1;
  const vdlBrightness = vdlPlan?.adjustments?.brightness ?? 1;
  const vdlLifetime = vdlPlan?.adjustments?.lifetime ?? 1;
  const withModifiers = useMemo<WithModifierLite[]>(() => {
    if (!isEnabled('r_vdl_with_modifiers_v1')) return [];
    const raw = vdlPlan?.withModifiers ?? [];
    // Only render kinds that have dedicated overlays.
    return raw.filter((m) => m.kind === 'mine' || m.kind === 'bouquet' || m.kind === 'petal' || m.kind === 'tail');
  }, [vdlPlan?.withModifiers]);
  const exactTubes = useMemo(() => {
    if (!isEnabled('r_vdl_exact_tubes_v1')) return [];
    return vdlPlan?.exactTubes ?? [];
  }, [vdlPlan?.exactTubes]);
  const rowPlans = useMemo(() => {
    if (!isEnabled('r_vdl_row_plans_v1')) return [];
    return vdlPlan?.rowPlans ?? [];
  }, [vdlPlan?.rowPlans]);
  // Resolve canonical Finale Cake-shot preset (rev5). Overrides per-shot
  // inner-burst color. shotCount/pattern remain caller-driven.
  const preset = useMemo(
    () => (presetId ? resolveCakeShotPresetProps(presetId) : undefined),
    [presetId],
  );
  const effectiveColor = preset?.innerColor ?? color;
  const shots = useMemo(() => {
    const rows = cakeRows || (shotCount <= 12 ? 1 : Math.max(1, Math.round(Math.sqrt(shotCount))));
    const tubesPerRow = Math.ceil(shotCount / rows);
    const angleOffsetRad = (angleOffset * Math.PI) / 180;
    const speedInv = 1 / Math.min(2.2, Math.max(0.5, vdlSpeed));
    const spreadK = Math.min(1.8, Math.max(0.5, vdlSpread));
    const s: { delay: number; angle: number; seed: number; offset: [number, number, number] }[] = [];

    // ── Exact-simulation override (`.../CAK` per-tube angle+delay) ──
    // When VDL parser produced an exactTubes[] list, honour it verbatim:
    // each tube maps 1:1 to a shot, with its own angle and delay accumulating
    // in ms (delay=0 means "with previous"). No row inference, no pattern math.
    if (exactTubes.length > 0) {
      let cumMs = 0;
      exactTubes.forEach((et, i) => {
        cumMs += Math.max(0, et.delayMs);
        const angle = (et.angleDeg * Math.PI) / 180 + angleOffsetRad;
        const ox = Math.sin(angle) * 0.15;
        const oz = Math.cos(angle) * 0.05;
        s.push({
          delay: Math.min(0.95, (cumMs / 1000) * speedInv),
          angle,
          seed: i + 1,
          offset: [ox, 0, oz] as [number, number, number],
        });
      });
      return s;
    }


    // ── Row-plans branch (`cakeDescription.rowSpecs`) ──
    // Each rowPlan carries its OWN pattern, per-row delay, duration and
    // parallel flag. Tubes are distributed across the declared rows
    // proportionally to shotCount (min 1 tube/row), then each row is fired
    // through computeRowFiring with the row's canonical pattern.
    if (rowPlans.length > 0) {
      const uniqueRowIdxs = Array.from(new Set(rowPlans.map((p) => p.rowIndex))).sort((a, b) => a - b);
      const rowByIdx = new Map<number, typeof rowPlans[number]>();
      for (const p of rowPlans) if (!rowByIdx.has(p.rowIndex)) rowByIdx.set(p.rowIndex, p);
      const totalRows = uniqueRowIdxs.length;
      const perRow = Math.max(1, Math.floor(shotCount / totalRows));
      let allocated = 0;
      let cumRowDelayMs = 0;
      uniqueRowIdxs.forEach((ridx, i) => {
        const plan = rowByIdx.get(ridx)!;
        const isLast = i === totalRows - 1;
        const tubesThisRow = isLast ? Math.max(1, shotCount - allocated) : perRow;
        // Row-level scheduling: explicit delayMs from plan, else stagger.
        if (plan.delayMs >= 0) cumRowDelayMs += plan.delayMs;
        else cumRowDelayMs += 350; // default inter-row 350ms when unspecified
        const baseDelay = (cumRowDelayMs / 1000) * speedInv;

        const canon = normalizeFiringPattern(plan.pattern);
        const spacingMs = plan.parallel
          ? 0
          : (plan.durationMs > 0 && tubesThisRow > 1
              ? plan.durationMs / (tubesThisRow - 1)
              : 80) * speedInv;
        const fanAngleDeg = 45 * spreadK;

        if (canon && isEnabled('r_vdl_firing_patterns')) {
          const firing = computeRowFiring({
            tubeCount: tubesThisRow,
            pattern: canon,
            spacingMs,
            fanAngleDeg,
          });
          for (const tf of firing) {
            const angle = (tf.angleDeg * Math.PI) / 180 + angleOffsetRad;
            const ox = Math.sin(angle) * 0.15;
            const oz = Math.cos(angle) * 0.05;
            s.push({
              delay: Math.min(0.95, baseDelay + tf.delayMs / 1000),
              angle,
              seed: allocated + tf.tubeIndex + 1,
              offset: [ox, 0, oz] as [number, number, number],
            });
          }
        } else {
          // No canonical pattern → straight-up, spaced by spacingMs.
          for (let t = 0; t < tubesThisRow; t++) {
            s.push({
              delay: Math.min(0.95, baseDelay + (t * spacingMs) / 1000),
              angle: angleOffsetRad,
              seed: allocated + t + 1,
              offset: [0, 0, 0] as [number, number, number],
            });
          }
        }
        allocated += tubesThisRow;
      });
      return s;
    }

    const canonPattern = normalizeFiringPattern(pattern);
    const useVdlFiring = isEnabled('r_vdl_firing_patterns') && canonPattern != null;

    let shotIdx = 0;
    for (let row = 0; row < rows; row++) {
      const tubesThisRow = Math.min(tubesPerRow, shotCount - shotIdx);
      const baseDelay = (row / rows) * 0.7 * speedInv;

      if (useVdlFiring) {
        // Canonical VDL row firing — spacingMs scales with speed (Fast/Slow)
        // and fanAngleDeg picks up VDL spread multiplier.
        const spacingMs = 80 * speedInv;
        const fanAngleDeg = 45 * spreadK;
        const firing = computeRowFiring({
          tubeCount: tubesThisRow,
          pattern: canonPattern!,
          spacingMs,
          fanAngleDeg,
        });
        for (const tf of firing) {
          const angle = (tf.angleDeg * Math.PI) / 180 + angleOffsetRad;
          const ox = Math.sin(angle) * 0.15;
          const oz = Math.cos(angle) * 0.05;
          const totalDelay = baseDelay + tf.delayMs / 1000;
          s.push({
            delay: Math.min(0.95, totalDelay),
            angle,
            seed: shotIdx + tf.tubeIndex + 1,
            offset: [ox, 0, oz] as [number, number, number],
          });
        }
      } else {
        // Legacy fallback: ad-hoc pattern angles + firing order.
        const patternAngles = getPatternAngles(pattern, tubesThisRow, row);
        const firingOrder = getFiringOrder(pattern, tubesThisRow);
        const allAtOnce = isAllAtOnce(pattern);
        for (let t = 0; t < tubesThisRow; t++) {
          const orderIdx = firingOrder.indexOf(t);
          const tubeDelay = allAtOnce ? 0 : (orderIdx / Math.max(1, tubesThisRow - 1)) * (0.85 / rows) * speedInv;
          const totalDelay = baseDelay + tubeDelay;
          const angle = patternAngles[t] * spreadK + angleOffsetRad;
          const ox = Math.sin(angle) * 0.15;
          const oz = Math.cos(angle) * 0.05;
          s.push({
            delay: Math.min(0.95, totalDelay),
            angle,
            seed: shotIdx + t + 1,
            offset: [ox, 0, oz] as [number, number, number],
          });
        }
      }
      shotIdx += tubesThisRow;
    }

    return s;
  }, [shotCount, pattern, cakeRows, angleOffset, vdlSpread, vdlSpeed, exactTubes, rowPlans]);

  const launchRotation = useMemo(() => {
    const headingRad = -(launchHeading || 0) * Math.PI / 180;
    const pitchRad = (90 - (launchPitch || 85)) * Math.PI / 180;
    return new THREE.Euler(pitchRad, headingRad, 0, 'YXZ');
  }, [launchHeading, launchPitch]);

  return (
    <group position={position} rotation={launchRotation}>
      {shots.map((shot, i) => {
        const shotDuration = (1 / shotCount) * (2.0 + caliber * 0.3); // larger caliber = longer per-shot duration
        const shotProgress = (progress - shot.delay) / shotDuration;
        const clamped = Math.max(0, Math.min(1, shotProgress));
        return (
          <group key={i}>
            <CakeShot
              offset={shot.offset}
              color={effectiveColor}
              progress={clamped}
              seed={shot.seed}
              angle={shot.angle}
              caliber={caliber}
            />
            {withModifiers.length > 0 && (
              <CakeShotModifiers
                offset={shot.offset}
                progress={clamped}
                angle={shot.angle}
                caliber={caliber}
                modifiers={withModifiers}
                sizeMul={Math.max(0.4, Math.min(2.2, vdlSize))}
                brightMul={Math.max(0.4, Math.min(2.2, vdlBrightness))}
                lifeMul={Math.max(0.4, Math.min(2.5, vdlLifetime))}
                fallbackColor={effectiveColor}
              />
            )}
          </group>
        );
      })}
    </group>
  );
}
