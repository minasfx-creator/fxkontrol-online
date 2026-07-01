/**
 * CometEffect — PyroJam 2026 grade comet with:
 * - GPU point cloud spark trail (120 particles, zero-GC)
 * - Ribbon trail with wider profile and core glow
 * - Smoke wake secondary cloud
 * - Combustion-flickering head with colored halo
 * - Ignition flare at launch
 */

import { useRef, useMemo, useEffect, useId } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getMortarVelocity, GRAVITY } from '@/lib/pyroPhysics';
import { getThreeBlending } from '@/lib/niagaraBlenderRules';
import { combustionFlicker, hash01, thermalColorRamp } from '@/lib/pyroNoise';
import { RibbonTrail } from '@/render_ultra/fireworks/ribbonTrailRenderer';
import { useProjectStore } from '@/store/useProjectStore';
import { getChemistryForRendering, autoMatchFormulation } from '@/render_ultra/fireworks/particleChemistry';
import { isEnabled } from '@/lib/featureFlags';
import { getBehavior } from '@/render/behavior/effectBehaviorMap';
import { resolveEffectVector } from '@/render/behavior/resolveEffectVector';
import { effectVectorDebug } from '@/render/behavior/effectVectorDebug';

const SPARK_COUNT = 192;        // ×1.6 — more visible rising trail (FWsim ref)
const SMOKE_WAKE_COUNT = 50;

// Pre-allocated objects for zero-GC per-frame
const _worldPos = new THREE.Vector3();
const _ribbonColor = new THREE.Color();

export default function CometEffect({
  position,
  color,
  progress,
  direction = 'up',
  mode,
  caliber = 3,
  angleOffset = 0,
  formulationId,
  launchHeading = 0,
  launchPitch = 85,
  vdlPlan,
}: {
  position: [number, number, number];
  color: string;
  progress: number;
  /** @deprecated use `mode`. 'up' → 'rising', 'down' → 'waterfall'. */
  direction?: 'up' | 'down';
  /** Canonical mode. 'rising' = cometa subindo (default), 'waterfall' = cai do alto. */
  mode?: 'rising' | 'waterfall';
  caliber?: number;
  angleOffset?: number;
  formulationId?: string;
  launchHeading?: number;
  launchPitch?: number;
  /** VDL Render Bridge plan — supplies `adjustments` multipliers (lifetime/size/speed). */
  vdlPlan?: { adjustments?: { size?: number; spread?: number; brightness?: number; lifetime?: number; speed?: number } };
}) {
  // VDL adjustment multipliers (Long → lifetime↑, Big → size↑, Fast → speed↑).
  const vdlLifetime = vdlPlan?.adjustments?.lifetime ?? 1;
  const vdlSize = vdlPlan?.adjustments?.size ?? 1;
  // Resolve mode (mode wins; direction is legacy alias)
  const effectiveMode: 'rising' | 'waterfall' = mode ?? (direction === 'down' ? 'waterfall' : 'rising');
  // Pad world Y (group is placed at `position`); we clamp local Y so world Y ≥ 0.
  const groundLocalY = -position[1];
  const { scene, camera } = useThree();
  const glowRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const sparkPointsRef = useRef<THREE.Points>(null);
  const smokePointsRef = useRef<THREE.Points>(null);
  const baseColor = useMemo(() => new THREE.Color(color), [color]);
  const v0 = useMemo(() => getMortarVelocity(caliber), [caliber]);

  // Ribbon trail
  const ribbonRef = useRef<RibbonTrail | null>(null);

  useEffect(() => {
    const ribbon = new RibbonTrail({
      maxPoints: 96,
      lifetime: 2.2 * Math.min(2.2, Math.max(0.5, vdlLifetime)),
      baseWidth: (0.3 + caliber * 0.15) * 1.6 * 1.4 * Math.min(1.8, Math.max(0.6, vdlSize)),  // wider trunk + brighter head (FWsim rising comet)
      blendMode: 'additive',
      widthCurve: [
        { t: 0, value: 1.0 },
        { t: 0.15, value: 0.85 },
        { t: 0.5, value: 0.5 },
        { t: 0.8, value: 0.2 },
        { t: 1, value: 0 },
      ],
    });
    scene.add(ribbon.mesh);
    ribbonRef.current = ribbon;

    return () => {
      scene.remove(ribbon.mesh);
      ribbon.dispose();
      ribbonRef.current = null;
    };
  }, [scene, caliber, vdlLifetime, vdlSize]);

  // Debug: publish resolved effect vector (arrow overlay) when flag ON.
  const _debugId = useId();
  useEffect(() => {
    if (!isEnabled('r_behavior_map_debug' as any)) return;
    const behavior = getBehavior('comet');
    if (!behavior) return;
    const r = resolveEffectVector({
      behavior,
      pts: { pan: launchHeading + angleOffset, tilt: 90 - launchPitch },
      parentHeadingDeg: 0,
      parentPitchDeg: launchPitch,
      jitterSeed: 0.5,
    });
    const debugKey = `comet:${_debugId}`;
    effectVectorDebug.publish({
      id: debugKey,
      family: 'comet',
      position: position as [number, number, number],
      canonical: [r.canonical.x, r.canonical.y, r.canonical.z],
      resolved: [r.unit.x, r.unit.y, r.unit.z],
    });
    return () => { effectVectorDebug.retract(debugKey); };
  }, [_debugId, position, launchHeading, launchPitch, angleOffset]);

  // Wobble path
  const wobbleSeeds = useMemo(() => ({
    freqX: 8 + Math.random() * 6,
    freqZ: 7 + Math.random() * 5,
    ampX: 0.08 + Math.random() * 0.15,
    ampZ: 0.06 + Math.random() * 0.12,
    phaseX: Math.random() * Math.PI * 2,
    phaseZ: Math.random() * Math.PI * 2,
  }), []);

  // GPU spark seeds (pre-allocated, zero-GC)
  const sparkSeeds = useMemo(() => {
    const seeds = new Float32Array(SPARK_COUNT * 6); // detachT, spreadAngle, drag, sizeBase, seed, turbAmp
    for (let i = 0; i < SPARK_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      seeds[i * 6] = 0.03 + Math.random() * 0.8; // detachT
      seeds[i * 6 + 1] = angle; // spread angle
      seeds[i * 6 + 2] = 0.90 + Math.random() * 0.08; // drag
      seeds[i * 6 + 3] = 0.04 + hash01(i * 3.7) * 0.10; // size variation (0.04–0.14)
      seeds[i * 6 + 4] = Math.random() * 999 + i; // seed
      seeds[i * 6 + 5] = 0.02 + Math.random() * 0.04; // turbulence amplitude
    }
    return seeds;
  }, []);

  // Spark GPU buffers
  const sparkPosBuffer = useMemo(() => new Float32Array(SPARK_COUNT * 3), []);
  const sparkColBuffer = useMemo(() => new Float32Array(SPARK_COUNT * 3), []);
  const sparkSizeBuffer = useMemo(() => new Float32Array(SPARK_COUNT), []);

  // Smoke wake seeds
  const smokeWakeSeeds = useMemo(() => {
    const s = new Float32Array(SMOKE_WAKE_COUNT * 3); // spawnProgress, seed, turbAmp
    for (let i = 0; i < SMOKE_WAKE_COUNT; i++) {
      s[i * 3] = (i / SMOKE_WAKE_COUNT) * 0.9 + 0.03;
      s[i * 3 + 1] = Math.random() * 999 + i;
      s[i * 3 + 2] = 0.04 + Math.random() * 0.08; // per-particle turbulence amplitude
    }
    return s;
  }, []);

  const smokePosBuffer = useMemo(() => new Float32Array(SMOKE_WAKE_COUNT * 3), []);
  const smokeColBuffer = useMemo(() => new Float32Array(SMOKE_WAKE_COUNT * 3), []);

  const lastProgressRef = useRef(0);

  // Launch axis unit vector in WORLD frame, baked from pitch/heading.
  // pitch=90 (vertical up) → (0,1,0). pitch=45 → tilted forward. heading rotates azimuth.
  // YXZ Euler convention (heading=Y, pitch=X), matching prior launchRotation semantics.
  const upVec = useMemo(() => {
    const headingRad = -(launchHeading || 0) * Math.PI / 180;
    const pitchRad = (90 - (launchPitch || 85)) * Math.PI / 180;
    // Rx(pitch) on (0,1,0) → (0, cos p, -sin p). Ry(heading) on that:
    const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);
    const ch = Math.cos(headingRad), sh = Math.sin(headingRad);
    // Ry(h) · (0, cp, -sp) = (sh*(-sp)... wait, Ry on x,y,z: (x*ch + z*sh, y, -x*sh + z*ch)
    // x=0,y=cp,z=-sp → (-sp*sh, cp, -sp*ch). Negate Z so positive pitch leans toward +Z (audience).
    return { x: -sp * sh, y: cp, z: -sp * ch };
  }, [launchHeading, launchPitch]);

  // Waterfall apex height (meters above pad). Used only when mode='waterfall'.
  const waterfallApex = useMemo(() => Math.max(4, caliber * 6), [caliber]);

  // Compute head position in LOCAL frame relative to group (which sits at world `position`).
  // World Y is preserved (gravity always world -Y); local Y is clamped so head never
  // goes below the ground plane (world Y = 0 ⇔ local Y = -position[1]).
  const getHeadPos = (prog: number) => {
    const maxT = v0 / Math.abs(GRAVITY) * 1.5;
    const t = prog * maxT * 0.5;
    let localY: number;
    let localX: number;
    let localZ: number;
    if (effectiveMode === 'waterfall') {
      // Cai do alto: começa em +apex, desce sob gravidade pura (world -Y).
      const fallT = prog * 1.5; // ~1.5s para atingir o solo de uma boa altura
      localY = waterfallApex - 0.5 * Math.abs(GRAVITY) * fallT * fallT;
      localX = Math.sin(prog * wobbleSeeds.freqX + wobbleSeeds.phaseX) * wobbleSeeds.ampX * 1.4;
      localZ = Math.cos(prog * wobbleSeeds.freqZ + wobbleSeeds.phaseZ) * wobbleSeeds.ampZ * 1.4;
    } else {
      // Rising: sobe ao longo do upVec (world frame), gravidade puxa world -Y.
      const riseDist = Math.max(0, v0 * t * 0.25);
      const worldDrop = 0.5 * Math.abs(GRAVITY) * t * t * 0.06;
      localX = upVec.x * riseDist + Math.sin(prog * wobbleSeeds.freqX + wobbleSeeds.phaseX) * wobbleSeeds.ampX;
      localY = upVec.y * riseDist - worldDrop;
      localZ = upVec.z * riseDist + Math.cos(prog * wobbleSeeds.freqZ + wobbleSeeds.phaseZ) * wobbleSeeds.ampZ;
    }
    // Clamp para nunca atravessar o solo absoluto.
    if (localY < groundLocalY) localY = groundLocalY;
    return { headX: localX, headY: localY, headZ: localZ, maxT };
  };

  useFrame((_, delta) => {
    const { headX, headY, headZ, maxT } = getHeadPos(progress);
    const time = performance.now() / 1000;

    // Wind
    const { wind } = useProjectStore.getState();
    const windRad = (wind.direction * Math.PI) / 180;
    const windX = wind.enabled ? Math.sin(windRad) * wind.speed * 0.06 : 0;
    const windZ = wind.enabled ? Math.cos(windRad) * wind.speed * 0.06 : 0;

    // ── Ribbon trail ──
    if (ribbonRef.current && progress > 0.01 && progress < 0.95) {
      _worldPos.set(
        position[0] + headX,
        position[1] + headY,
        position[2] + headZ
      );

      const headHeat = Math.max(0, 1 - progress * 0.5);
      // Inner core glow: brighter white-hot at center
      const coreBoost = 1.0 + headHeat * 0.8;
      _ribbonColor.setRGB(
        THREE.MathUtils.lerp(baseColor.r, 1.0, headHeat * 0.6) * coreBoost,
        THREE.MathUtils.lerp(baseColor.g, 0.95, headHeat * 0.5) * coreBoost,
        THREE.MathUtils.lerp(baseColor.b, 0.7, headHeat * 0.35) * coreBoost,
      );

      ribbonRef.current.addPoint(_worldPos, _ribbonColor, headHeat);
      const camPos = camera instanceof THREE.PerspectiveCamera ? camera.position : undefined;
      ribbonRef.current.update(delta, camPos);
    }

    // ── Combustion head glow ──
    if (glowRef.current) {
      glowRef.current.position.set(headX, headY, headZ);
      const combFlicker = combustionFlicker(42.7, time, 1.3);
      const pulse = combFlicker;
      glowRef.current.scale.setScalar((0.2 + (1 - progress) * 0.4) * pulse);
    }

    // ── Colored halo ──
    if (haloRef.current) {
      haloRef.current.position.set(headX, headY, headZ);
      haloRef.current.scale.setScalar((0.5 + (1 - progress) * 0.6));
    }

    // ── GPU spark cloud ──
    if (sparkPointsRef.current) {
      const posArr = sparkPosBuffer;
      const colArr = sparkColBuffer;
      const sizeArr = sparkSizeBuffer;

      for (let i = 0; i < SPARK_COUNT; i++) {
        const detachT = sparkSeeds[i * 6];
        const spreadAngle = sparkSeeds[i * 6 + 1];
        const drag = sparkSeeds[i * 6 + 2];
        const sizeBase = sparkSeeds[i * 6 + 3];
        const seed = sparkSeeds[i * 6 + 4];

        if (progress < detachT) {
          posArr[i * 3] = 0;
          posArr[i * 3 + 1] = -1000;
          posArr[i * 3 + 2] = 0;
          colArr[i * 3] = colArr[i * 3 + 1] = colArr[i * 3 + 2] = 0;
          sizeArr[i] = 0;
          continue;
        }

        const elapsed = (progress - detachT) * 2.8;
        const dragFactor = Math.pow(drag, elapsed * 60);

        const detachPos = getHeadPos(detachT);
        const spreadSpeed = 0.3 + hash01(seed) * 1.2;

        const sparkX = detachPos.headX + Math.cos(spreadAngle) * spreadSpeed * elapsed * dragFactor + windX * elapsed * elapsed * 0.3;
        // Gravity acts in world -Y; clamp at ground (groundLocalY).
        let sparkY = detachPos.headY + GRAVITY * elapsed * elapsed * 0.4;
        const sparkZ = detachPos.headZ + Math.sin(spreadAngle) * spreadSpeed * elapsed * dragFactor + windZ * elapsed * elapsed * 0.3;

        if (sparkY < groundLocalY) {
          // Rest on ground — never under terrain.
          sparkY = groundLocalY;
        }

        posArr[i * 3] = sparkX;
        posArr[i * 3 + 1] = sparkY;
        posArr[i * 3 + 2] = sparkZ;

        // Thermal color ramp: orange → red → charcoal
        const sparkLife = Math.min(1, elapsed * 1.0);
        const thermal = thermalColorRamp(1.0, 0.5, 0.1, sparkLife * 0.7 + 0.15, 1.0);
        const sparkFade = Math.max(0, 1 - sparkLife);

        colArr[i * 3] = thermal.r * sparkFade;
        colArr[i * 3 + 1] = thermal.g * sparkFade;
        colArr[i * 3 + 2] = thermal.b * sparkFade;
        
        // Per-particle size
        sizeArr[i] = sizeBase * (1 - sparkLife * 0.5);
      }

      const sparkGeo = sparkPointsRef.current.geometry;
      const sPosAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      const sColAttr = sparkGeo.getAttribute('color') as THREE.BufferAttribute;
      const sSizeAttr = sparkGeo.getAttribute('size') as THREE.BufferAttribute;
      if (sPosAttr) sPosAttr.needsUpdate = true;
      if (sColAttr) sColAttr.needsUpdate = true;
      if (sSizeAttr) sSizeAttr.needsUpdate = true;
    }

    // ── Smoke wake ──
    if (smokePointsRef.current && progress > 0.05) {
      const sPos = smokePosBuffer;
      const sCol = smokeColBuffer;

      for (let i = 0; i < SMOKE_WAKE_COUNT; i++) {
        const spawnProg = smokeWakeSeeds[i * 3];
        const seed = smokeWakeSeeds[i * 3 + 1];
        const turbAmp = smokeWakeSeeds[i * 3 + 2];

        if (progress < spawnProg) {
          sPos[i * 3 + 1] = -1000;
          sCol[i * 3] = sCol[i * 3 + 1] = sCol[i * 3 + 2] = 0;
          continue;
        }

        const smokeAge = (progress - spawnProg) * 3;
        if (smokeAge > 1.5) {
          sPos[i * 3 + 1] = -1000;
          sCol[i * 3] = sCol[i * 3 + 1] = sCol[i * 3 + 2] = 0;
          continue;
        }

        const spawnPos = getHeadPos(spawnProg);
        const turbX = Math.sin(time * 0.2 + seed * 3.7) * turbAmp;
        const turbZ = Math.cos(time * 0.15 + seed * 5.1) * turbAmp * 0.8;

        sPos[i * 3] = spawnPos.headX + turbX + windX * smokeAge * 0.5;
        // Smoke drifts upward in world +Y, never below ground.
        sPos[i * 3 + 1] = Math.max(groundLocalY, spawnPos.headY + smokeAge * 0.15);
        sPos[i * 3 + 2] = spawnPos.headZ + turbZ + windZ * smokeAge * 0.5;

        const smokeFade = Math.max(0, 1 - smokeAge / 1.5) * 0.09;
        sCol[i * 3] = 0.3 * smokeFade;
        sCol[i * 3 + 1] = 0.25 * smokeFade;
        sCol[i * 3 + 2] = 0.2 * smokeFade;
      }

      const smokeGeo = smokePointsRef.current.geometry;
      const smPosAttr = smokeGeo.getAttribute('position') as THREE.BufferAttribute;
      const smColAttr = smokeGeo.getAttribute('color') as THREE.BufferAttribute;
      if (smPosAttr) smPosAttr.needsUpdate = true;
      if (smColAttr) smColAttr.needsUpdate = true;
    }

    lastProgressRef.current = progress;
  });

  const headFade = Math.max(0, 1 - progress * 0.5);
  const { headX, headY, headZ } = getHeadPos(progress);
  const screenBlend = useMemo(() => getThreeBlending('screen'), []);
  // launchPitch/launchHeading are now baked into upVec (world-frame trajectory),
  // so the root group is NOT rotated. This guarantees gravity stays in world -Y
  // and prevents sparks/wake from "rotating into the ground" when pitch < 90.

  return (
    <group position={position} renderOrder={50}>
      {/* Ignition flare — aggressive first 3%. Pinned at mortar mouth (local origin),
          which equals world `position` since the group is unrotated. */}
      {progress < 0.03 && (
        <mesh position={[0, Math.max(0.1, groundLocalY + 0.1), 0]}>
          <sphereGeometry args={[0.4 + progress * 60, 12, 12]} />
          <meshBasicMaterial
            color="#FFEECC"
            transparent
            opacity={0.8 * (1 - progress / 0.03)}
            blending={screenBlend.blending}
            blendEquation={screenBlend.blendEquation}
            blendSrc={screenBlend.blendSrc as any}
            blendDst={screenBlend.blendDst as any}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      )}

      {/* GPU spark cloud */}
      <points ref={sparkPointsRef} frustumCulled={false} renderOrder={50}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkPosBuffer, 3]} />
          <bufferAttribute attach="attributes-color" args={[sparkColBuffer, 3]} />
          <bufferAttribute attach="attributes-size" args={[sparkSizeBuffer, 1]} />
        </bufferGeometry>
        <shaderMaterial
          vertexShader={`
            attribute float size;
            attribute vec3 color;
            varying vec3 vColor;
            void main() {
              vColor = color;
              vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = size * (300.0 / -mvPosition.z);
              gl_PointSize = clamp(gl_PointSize, 1.0, 48.0);
              gl_Position = projectionMatrix * mvPosition;
            }
          `}
          fragmentShader={`
            varying vec3 vColor;
            void main() {
              float dist = length(gl_PointCoord - vec2(0.5));
              if (dist > 0.5) discard;
              float alpha = smoothstep(0.5, 0.15, dist);
              gl_FragColor = vec4(vColor, alpha * 0.9);
            }
          `}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Smoke wake cloud */}
      <points ref={smokePointsRef} frustumCulled={false} renderOrder={50}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[smokePosBuffer, 3]} />
          <bufferAttribute attach="attributes-color" args={[smokeColBuffer, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={1.5 + caliber * 0.4}
          vertexColors
          transparent
          opacity={0.09}
          depthWrite={false}
          depthTest={false}
          sizeAttenuation
        />
      </points>

      {/* Combustion head glow — flickering white core */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.25, 12, 12]} />
        <meshBasicMaterial
          color="#FFFFDD"
          transparent
          opacity={0.8 * headFade}
          blending={screenBlend.blending}
          blendEquation={screenBlend.blendEquation}
          blendSrc={screenBlend.blendSrc as any}
          blendDst={screenBlend.blendDst as any}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      {/* Colored halo ring around head */}
      {headFade > 0.15 && (
        <mesh ref={haloRef} position={[headX, headY, headZ]}>
          <sphereGeometry args={[0.55, 10, 10]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.12 * headFade}
            blending={screenBlend.blending}
            blendEquation={screenBlend.blendEquation}
            blendSrc={screenBlend.blendSrc as any}
            blendDst={screenBlend.blendDst as any}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      )}
    </group>
  );
}
