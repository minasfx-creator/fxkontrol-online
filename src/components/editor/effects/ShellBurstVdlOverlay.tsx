/**
 * ShellBurstVdlOverlay — VDL `with …` overlays for aerial shells.
 *
 * Composes visually with ShellBurstRenderer / FireworkBurst at the same
 * world position. Renders `petal` (colored equatorial ring at burst apex)
 * and `tail` (extra bright ember trail during first ~15% of life) modifiers.
 *
 * `mine`/`bouquet` are cake-only (ground devices) and are ignored here.
 *
 * Gated by `r_vdl_shell_with_modifiers_v1` (default ON). Pure additive
 * overlay — never mutates the underlying burst geometry.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { isEnabled } from '@/lib/featureFlags';
import {
  resolvePartAdjustment,
  type AdjustmentMultipliers,
  type EffectPart,
} from '@/render/vdl/vdlRenderBridge';

export interface ShellWithModifier {
  kind: 'mine' | 'bouquet' | 'petal' | 'tail' | 'mixedStars' | 'pistil';
  shape?: string;
  color?: string;
  colorName?: string;
  raw?: string;
}

interface Props {
  position: [number, number, number];
  progress: number;
  caliber: number;
  fallbackColor: string;
  modifiers: ShellWithModifier[];
  /** Preferred: full typed multipliers (routed per-part via resolvePartAdjustment). */
  adjustments?: AdjustmentMultipliers;
  /** Back-compat aggregate multipliers (used when `adjustments` absent). */
  sizeMul?: number;
  brightMul?: number;
  lifeMul?: number;
}

// Modifier kind → EffectPart mapping (kept local — overlay is the only consumer).
const KIND_TO_PART: Record<ShellWithModifier['kind'], EffectPart> = {
  petal: 'petal',
  tail: 'tail',
  pistil: 'tip' as EffectPart, // pistil = star heart → tipBrightness axis
  mine: 'mine',
  bouquet: 'mine',
  mixedStars: 'base',
};

export default function ShellBurstVdlOverlay({
  position,
  progress,
  caliber,
  fallbackColor,
  modifiers,
  adjustments,
  sizeMul = 1,
  brightMul = 1,
  lifeMul = 1,
}: Props) {
  const active = isEnabled('r_vdl_shell_with_modifiers_v1');
  const filtered = useMemo(
    () => (active ? modifiers.filter((m) => m.kind === 'petal' || m.kind === 'tail' || m.kind === 'pistil') : []),
    [modifiers, active],
  );
  if (filtered.length === 0) return null;
  if (progress <= 0 || progress >= 1) return null;

  // Per-part resolver: uses typed slice when available, otherwise falls back
  // to the aggregate mul props (back-compat with pre-typed callers).
  const resolveMuls = (kind: ShellWithModifier['kind']): { size: number; bright: number; life: number } => {
    if (adjustments) {
      const part = KIND_TO_PART[kind] ?? 'base';
      const pa = resolvePartAdjustment(adjustments, part);
      return {
        size: Math.max(0.4, Math.min(2.5, pa.size)),
        bright: Math.max(0.4, Math.min(3, pa.brightness)),
        life: Math.max(0.4, Math.min(2.5, pa.lifetime)),
      };
    }
    return {
      size: Math.max(0.4, Math.min(2.2, sizeMul)),
      bright: Math.max(0.4, Math.min(2.2, brightMul)),
      life: Math.max(0.4, Math.min(2.5, lifeMul)),
    };
  };

  return (
    <group position={position}>
      {filtered.map((mod, idx) => {
        const color = mod.color ?? fallbackColor;

        // ── PETAL: colored equatorial ring around the burst apex ──
        if (mod.kind === 'petal') {
          const { size, bright } = resolveMuls('petal');
          // Ring rises with early burst, then holds through ~85% of life.
          if (progress > 0.85) return null;
          const ringCount = 20;
          const t = Math.min(1, progress / 0.35);
          const ringR = (1.4 + caliber * 0.45) * size * (0.35 + t * 0.85);
          const fade = 1 - Math.max(0, (progress - 0.35)) / 0.5;
          const shape = (mod.shape ?? 'ring').toLowerCase();
          const flatten = shape === 'palm' || shape === 'willow' || shape === 'kamuro' ? 0.25 : 1.0;
          return (
            <group key={`shell-petal-${idx}`}>
              {Array.from({ length: ringCount }).map((_, j) => {
                const a = (j / ringCount) * Math.PI * 2;
                const rx = Math.cos(a) * ringR;
                const rz = Math.sin(a) * ringR * flatten;
                return (
                  <mesh key={j} position={[rx, 0, rz]}>
                    <sphereGeometry args={[0.11 + caliber * 0.025, 5, 5]} />
                    <meshBasicMaterial
                      color={color}
                      transparent
                      opacity={Math.min(1, 0.9 * fade * bright)}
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

        // ── TAIL: bright ember trail immediately below the burst point ──
        if (mod.kind === 'tail') {
          const { size, bright, life } = resolveMuls('tail');
          if (progress >= 0.25) return null;
          const lp = progress / 0.25;
          const trailLen = 14;
          const trailH = (2.2 + caliber * 0.4) * life;
          return (
            <group key={`shell-tail-${idx}`}>
              {Array.from({ length: trailLen }).map((_, j) => {
                const ty = -trailH * (j / trailLen) * lp;
                const fade = Math.pow(1 - j / trailLen, 1.5);
                return (
                  <mesh key={j} position={[0, ty, 0]}>
                    <sphereGeometry args={[(0.06 + caliber * 0.012) * size, 4, 4]} />
                    <meshBasicMaterial
                      color={color}
                      transparent
                      opacity={Math.min(1, 0.7 * fade * bright)}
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

        // ── PISTIL: dense colored core sphere at burst center ──
        // Distinct from petal (ring): pistil is a solid inner heart that
        // pulses with the burst. Small (0.35× petal radius) and short-lived.
        if (mod.kind === 'pistil') {
          const { size, bright } = resolveMuls('pistil');
          if (progress > 0.75) return null;
          const t = Math.min(1, progress / 0.28);
          const coreR = (0.55 + caliber * 0.18) * size * (0.4 + t * 0.9);
          const fade = 1 - Math.max(0, (progress - 0.28)) / 0.5;
          const seedCount = 14;
          return (
            <group key={`shell-pistil-${idx}`}>
              {/* Bright core */}
              <mesh>
                <sphereGeometry args={[coreR * 0.45, 12, 12]} />
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={Math.min(1, 1.0 * fade * bright)}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  depthTest={false}
                />
              </mesh>
              {/* Fibonacci-distributed seed embers on the pistil surface */}
              {Array.from({ length: seedCount }).map((_, j) => {
                const phi = Math.acos(1 - (2 * (j + 0.5)) / seedCount);
                const theta = Math.PI * (1 + Math.sqrt(5)) * j;
                const sx = coreR * Math.sin(phi) * Math.cos(theta);
                const sy = coreR * Math.cos(phi);
                const sz = coreR * Math.sin(phi) * Math.sin(theta);
                return (
                  <mesh key={j} position={[sx, sy, sz]}>
                    <sphereGeometry args={[(0.09 + caliber * 0.018) * size, 5, 5]} />
                    <meshBasicMaterial
                      color={color}
                      transparent
                      opacity={Math.min(1, 0.85 * fade * bright)}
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
        return null;
      })}
    </group>
  );
}
