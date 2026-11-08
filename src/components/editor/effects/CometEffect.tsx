/**
 * CometEffect — PyroJam 2026 grade comet with:
 * - GPU point cloud spark trail (120 particles, zero-GC)
 * - Ribbon trail with wider profile and core glow
 * - Smoke wake secondary cloud
 * - Combustion-flickering head with colored halo
 * - Ignition flare at launch
 */

import { scaleParticleCount } from '@/render/finish/renderQuality';
import { useRef, useMemo, useEffect, useId } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getMortarVelocity, GRAVITY } from '@/lib/pyroPhysics';
import {
  G, apexTime, cometStateAt, perpendicularBasis, rearwardEjection, resolveLaunchAxis,
  type CometState,
} from '@/lib/cometBallistics';
import { getThreeBlending } from '@/lib/niagaraBlenderRules';
import { combustionFlicker, hash01, thermalColorRamp } from '@/lib/pyroNoise';
import { RibbonTrail } from '@/render_ultra/fireworks/ribbonTrailRenderer';
import { useProjectStore } from '@/store/useProjectStore';
import { getChemistryForRendering, autoMatchFormulation } from '@/render_ultra/fireworks/particleChemistry';
import { isEnabled } from '@/lib/featureFlags';
import { getBehavior } from '@/render/behavior/effectBehaviorMap';
import { resolveEffectVector } from '@/render/behavior/resolveEffectVector';
import { effectVectorDebug } from '@/render/behavior/effectVectorDebug';
import { fastCos, fastSin } from '@/lib/trigLut';
import type { BurstVisualCalibration } from '@/lib/burstLabCalibration';
import { cometEnvelope, cometLightIntensity, seededCometRandom, type CometAppearance } from '@/lib/cometVisualState';


const SPARK_COUNT = scaleParticleCount(300, 120); // phones get a smaller spark budget (resolved once per page load)        // denser spark wake (Finale-style tail made of sparks)        // ×1.6 — more visible rising trail (FWsim ref)
const SMOKE_WAKE_COUNT = 50;

interface HeadState {
  headX: number; headY: number; headZ: number;
  vx: number; vy: number; vz: number;
}

// Pre-allocated objects for zero-GC per-frame
const _worldPos = new THREE.Vector3();
const _ribbonColor = new THREE.Color();
const _detachVel = { x: 0, y: 0, z: 0 };

// LUT térmica das faíscas: `thermalColorRamp` alocava um objeto por faísca por
// frame (192/frame/cometa) e os argumentos só variam por `sparkLife`. Como a
// curva é determinística, pré-calculamos 64 amostras uma única vez.
const THERMAL_LUT_SIZE = 64;
const _thermalLut = (() => {
  const lut = new Float32Array(THERMAL_LUT_SIZE * 3);
  for (let i = 0; i < THERMAL_LUT_SIZE; i++) {
    const life = i / (THERMAL_LUT_SIZE - 1);
    const c = thermalColorRamp(1.0, 0.5, 0.1, life * 0.7 + 0.15, 1.0);
    lut[i * 3] = c.r;
    lut[i * 3 + 1] = c.g;
    lut[i * 3 + 2] = c.b;
  }
  return lut;
})();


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
  visualCalibration,
  deterministicSeed,
  simulationTime,
  simulationDuration,
  appearance = 'glitter',
}: {
  position: [number, number, number];
  color: string;
  progress: number;
  visualCalibration?: BurstVisualCalibration;
  deterministicSeed?: number;
  simulationTime?: number;
  simulationDuration?: number;
  appearance?: CometAppearance;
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
  const rand = useMemo(() => deterministicSeed === undefined ? Math.random : seededCometRandom(deterministicSeed), [deterministicSeed]);
  const calibration = visualCalibration;
  const envelope = cometEnvelope(progress, calibration?.lifetimeMultiplier ?? 1);
  const vdlLifetime = vdlPlan?.adjustments?.lifetime ?? 1;
  const vdlSize = vdlPlan?.adjustments?.size ?? 1;
  // Resolve mode (mode wins; direction is legacy alias)
  const effectiveMode: 'rising' | 'waterfall' = mode ?? (direction === 'down' ? 'waterfall' : 'rising');
  // Pad world Y (group is placed at `position`); we clamp local Y so world Y ≥ 0.
  const groundLocalY = -position[1];
  const { scene, camera } = useThree();
  const glowRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const glowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const headLightRef = useRef<THREE.PointLight>(null);
  const sparkPointsRef = useRef<THREE.Points>(null);
  const smokePointsRef = useRef<THREE.Points>(null);
  const baseColor = useMemo(() => new THREE.Color(color), [color]);
  const v0 = useMemo(() => getMortarVelocity(caliber), [caliber]);

  // Ribbon trail
  const ribbonRef = useRef<RibbonTrail | null>(null);

  useEffect(() => {
    const ribbon = new RibbonTrail({
      maxPoints: 96,
      lifetime: 0.5 * Math.min(2.2, Math.max(0.5, vdlLifetime)),
      baseWidth: 0.35 * (0.25 + caliber * 0.10) * (calibration?.particleSizeMultiplier ?? 1) * Math.min(1.8, Math.max(0.6, vdlSize)),  // wider trunk + brighter head (FWsim rising comet)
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
  }, [scene, caliber, vdlLifetime, vdlSize, calibration]);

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
    freqX: 8 + rand() * 6,
    freqZ: 7 + rand() * 5,
    ampX: 0.08 + rand() * 0.15,
    ampZ: 0.06 + rand() * 0.12,
    phaseX: rand() * Math.PI * 2,
    phaseZ: rand() * Math.PI * 2,
  }), [rand]);

  // GPU spark seeds (pre-allocated, zero-GC)
  const sparkSeeds = useMemo(() => {
    const seeds = new Float32Array(SPARK_COUNT * 6); // detachT, spreadAngle, drag, sizeBase, seed, turbAmp
    for (let i = 0; i < SPARK_COUNT; i++) {
      const angle = rand() * Math.PI * 2;
      seeds[i * 6] = 0.01 + rand() * 0.84; // detachT (gated by envelope.emitting)
      seeds[i * 6 + 1] = angle; // spread angle
      seeds[i * 6 + 2] = 0.90 + rand() * 0.08; // drag
      seeds[i * 6 + 3] = 0.08 + hash01(i * 3.7) * 0.14; // size variation (0.04–0.14)
      seeds[i * 6 + 4] = rand() * 999 + i; // seed
      seeds[i * 6 + 5] = 0.02 + rand() * 0.04; // turbulence amplitude
    }
    return seeds;
  }, [rand]);

  // Spark GPU buffers
  const sparkPosBuffer = useMemo(() => new Float32Array(SPARK_COUNT * 3), []);
  const sparkColBuffer = useMemo(() => new Float32Array(SPARK_COUNT * 3), []);
  const sparkSizeBuffer = useMemo(() => new Float32Array(SPARK_COUNT), []);

  // Smoke wake seeds
  const smokeWakeSeeds = useMemo(() => {
    const s = new Float32Array(SMOKE_WAKE_COUNT * 3); // spawnProgress, seed, turbAmp
    for (let i = 0; i < SMOKE_WAKE_COUNT; i++) {
      s[i * 3] = (i / SMOKE_WAKE_COUNT) * 0.62 + 0.01;
      s[i * 3 + 1] = rand() * 999 + i;
      s[i * 3 + 2] = 0.04 + rand() * 0.08; // per-particle turbulence amplitude
    }
    return s;
  }, [rand]);

  const smokePosBuffer = useMemo(() => new Float32Array(SMOKE_WAKE_COUNT * 3), []);
  const smokeColBuffer = useMemo(() => new Float32Array(SMOKE_WAKE_COUNT * 3), []);

  // LUT de turbulência da fumaça: fases e amplitudes são constantes por
  // partícula — pré-calculadas uma vez em vez de multiplicadas a cada frame.
  const smokeTurbCache = useMemo(() => {
    const c = new Float32Array(SMOKE_WAKE_COUNT * 4); // phaseX, phaseZ, ampX, ampZ
    for (let i = 0; i < SMOKE_WAKE_COUNT; i++) {
      const seed = smokeWakeSeeds[i * 3 + 1];
      const turbAmp = smokeWakeSeeds[i * 3 + 2];
      c[i * 4] = seed * 3.7;
      c[i * 4 + 1] = seed * 5.1;
      c[i * 4 + 2] = turbAmp;
      c[i * 4 + 3] = turbAmp * 0.8;
    }
    return c;
  }, [smokeWakeSeeds]);


  const lastProgressRef = useRef(0);

  // Eixo de lançamento unitário no frame do MUNDO, canonizado (SHELLCALC):
  // pitch é interpretado de forma tolerante e clampado, então um cometa que
  // sobe nunca nasce apontando para baixo. `angleOffset` inclina o tubo no
  // leque, como em cake/candle.
  const ballistics = isEnabled('r_comet_ballistics_v1' as any);
  const axis = useMemo(
    () => resolveLaunchAxis(launchHeading || 0, launchPitch ?? 85, angleOffset || 0, 45),
    [launchHeading, launchPitch, angleOffset],
  );
  const upVec = axis;

  // Waterfall apex height (meters above pad). Used only when mode='waterfall'.
  const waterfallApex = useMemo(() => Math.max(4, caliber * 6), [caliber]);

  // Estado balístico reaproveitado (zero-GC).
  const _state = useMemo<CometState>(
    () => ({ px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, speed: 0 }),
    [],
  );
  const _perpR = useMemo(() => ({ x: 1, y: 0, z: 0 }), []);
  const _perpU = useMemo(() => ({ x: 0, y: 0, z: 1 }), []);
  const _eject = useMemo(() => ({ x: 0, y: 0, z: 0 }), []);

  // Duração de voo mapeada em progress ∈ [0,1].
  const flightTime = useMemo(() => {
    if (simulationDuration !== undefined) return simulationDuration;
    if (effectiveMode === 'waterfall') return 1.5;
    // Um pouco além do apogeu — o cometa queima antes de cair de volta.
    return Math.max(0.8, apexTime(v0 * 0.55, axis) * 1.35);
  }, [effectiveMode, v0, axis, simulationDuration]);

  // Posição + velocidade da cabeça em coordenadas LOCAIS ao grupo (que está em
  // world `position`). Gravidade é sempre world −Y; o Y local é clampado para
  // a cabeça nunca furar o solo.
  // Estado da cabeça escrito em scratch (zero-GC). Antes cada chamada alocava
  // um objeto literal — e havia 1 + SPARK_COUNT + SMOKE_WAKE_COUNT chamadas
  // POR FRAME, por cometa (≈243 objetos/frame/disparo).
  const _head = useMemo<HeadState>(
    () => ({ headX: 0, headY: 0, headZ: 0, vx: 0, vy: 0, vz: 0 }),
    [],
  );

  const writeHeadState = (prog: number, out: HeadState): HeadState => {
    const t = Math.max(0, prog) * flightTime;
    if (effectiveMode === 'waterfall') {
      const localY = waterfallApex - 0.5 * G * t * t;
      out.headX = Math.sin(prog * wobbleSeeds.freqX + wobbleSeeds.phaseX) * wobbleSeeds.ampX * 1.4;
      out.headY = Math.max(groundLocalY, localY);
      out.headZ = Math.cos(prog * wobbleSeeds.freqZ + wobbleSeeds.phaseZ) * wobbleSeeds.ampZ * 1.4;
      out.vx = 0; out.vy = -G * t; out.vz = 0;
      return out;
    }

    if (!ballistics) {
      // Legado: subida linear com queda amortecida (mantido para A/B).
      const riseDist = Math.max(0, v0 * t * 0.25);
      const worldDrop = 0.5 * G * t * t * 0.06;
      out.headX = axis.x * riseDist + Math.sin(prog * wobbleSeeds.freqX + wobbleSeeds.phaseX) * wobbleSeeds.ampX;
      out.headY = Math.max(groundLocalY, axis.y * riseDist - worldDrop);
      out.headZ = axis.z * riseDist + Math.cos(prog * wobbleSeeds.freqZ + wobbleSeeds.phaseZ) * wobbleSeeds.ampZ;
      out.vx = axis.x * v0; out.vy = axis.y * v0; out.vz = axis.z * v0;
      return out;
    }

    // Massa pontual com arrasto + consumo do cometa (forma fechada).
    cometStateAt(t, v0 * 0.55, axis, _state, 0.42 * (calibration?.dragMultiplier ?? 1));
    // Balloting: o cometa chacoalha no tubo e ondula PERPENDICULAR ao eixo,
    // não em X/Z fixos — por isso a oscilação usa a base perpendicular.
    perpendicularBasis(axis, _perpR, _perpU);
    const wx = Math.sin(prog * wobbleSeeds.freqX + wobbleSeeds.phaseX) * wobbleSeeds.ampX;
    const wz = Math.cos(prog * wobbleSeeds.freqZ + wobbleSeeds.phaseZ) * wobbleSeeds.ampZ;
    out.headX = _state.px + _perpR.x * wx + _perpU.x * wz;
    out.headY = Math.max(groundLocalY, _state.py + _perpR.y * wx + _perpU.y * wz);
    out.headZ = _state.pz + _perpR.z * wx + _perpU.z * wz;
    out.vx = _state.vx; out.vy = _state.vy; out.vz = _state.vz;
    return out;
  };

  // Os pontos de "detach" das faíscas e de spawn da fumaça são CONSTANTES no
  // tempo (dependem só de detachT/spawnProgress e da trajetória). Antes eram
  // resolvidos a cada frame: 242 soluções balísticas/frame/cometa jogadas fora.
  // Agora são pré-calculados uma vez por trajetória.
  const trajectoryKey = `${effectiveMode}|${v0}|${axis.x},${axis.y},${axis.z}|${flightTime}|${groundLocalY}|${ballistics}|${waterfallApex}|${calibration?.dragMultiplier ?? 1}`;

  const sparkDetachCache = useMemo(() => {
    const cache = new Float32Array(SPARK_COUNT * 6); // x,y,z,vx,vy,vz
    const tmp: HeadState = { headX: 0, headY: 0, headZ: 0, vx: 0, vy: 0, vz: 0 };
    for (let i = 0; i < SPARK_COUNT; i++) {
      writeHeadState(sparkSeeds[i * 6], tmp);
      cache[i * 6] = tmp.headX;
      cache[i * 6 + 1] = tmp.headY;
      cache[i * 6 + 2] = tmp.headZ;
      cache[i * 6 + 3] = tmp.vx;
      cache[i * 6 + 4] = tmp.vy;
      cache[i * 6 + 5] = tmp.vz;
    }
    return cache;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trajectoryKey, sparkSeeds, wobbleSeeds]);

  const smokeSpawnCache = useMemo(() => {
    const cache = new Float32Array(SMOKE_WAKE_COUNT * 3);
    const tmp: HeadState = { headX: 0, headY: 0, headZ: 0, vx: 0, vy: 0, vz: 0 };
    for (let i = 0; i < SMOKE_WAKE_COUNT; i++) {
      writeHeadState(smokeWakeSeeds[i * 3], tmp);
      cache[i * 3] = tmp.headX;
      cache[i * 3 + 1] = tmp.headY;
      cache[i * 3 + 2] = tmp.headZ;
    }
    return cache;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trajectoryKey, smokeWakeSeeds, wobbleSeeds]);



  const ribbonHead = useMemo<HeadState>(() => ({ headX: 0, headY: 0, headZ: 0, vx: 0, vy: 0, vz: 0 }), []);
  const headOrientation = useMemo(() => new THREE.Vector3(), []);
  const colorScratch = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const { headX, headY, headZ } = writeHeadState(progress, _head);
    const time = simulationTime ?? progress * flightTime;
    const { wind } = useProjectStore.getState();
    const windRad = (wind.direction * Math.PI) / 180;
    const windX = simulationTime === undefined && wind.enabled ? Math.sin(windRad) * wind.speed * 0.06 : 0;
    const windZ = simulationTime === undefined && wind.enabled ? Math.cos(windRad) * wind.speed * 0.06 : 0;
    const currentEnvelope = cometEnvelope(progress, calibration?.lifetimeMultiplier ?? 1);
    colorScratch.copy(baseColor);
    if (appearance === 'color-changing') colorScratch.lerp(_ribbonColor.setRGB(0.2, 0.6, 1), Math.min(1, progress * 1.8));

    // Reconstruct a short tail from canonical historical samples. Stable on seek,
    // pause and different frame rates; no accumulated per-viewport timer.
    const ribbon = ribbonRef.current;
    if (ribbon) {
      ribbon.clear();
      const tailSeconds = 0.35 * (calibration?.afterglowMultiplier ?? 1);
      for (let i = 0; i < 48; i++) {
        const sampleTime = time - tailSeconds + i * tailSeconds / 47;
        const sampleProgress = sampleTime / flightTime;
        const sampleEnvelope = cometEnvelope(sampleProgress, calibration?.lifetimeMultiplier ?? 1);
        if (sampleTime <= 0 || !sampleEnvelope.emitting) continue;
        writeHeadState(sampleProgress, ribbonHead);
        _worldPos.set(position[0] + ribbonHead.headX, position[1] + ribbonHead.headY, position[2] + ribbonHead.headZ);
        ribbon.addPoint(_worldPos, colorScratch, sampleEnvelope.head * (calibration?.hdrMultiplier ?? 1), undefined, time - sampleTime);
      }
      ribbon.update(0, camera.position);
    }

    // ── Combustion head glow ──
    // Intensidade/opacidade são calculadas AQUI (por frame), no mesmo tick da
    // posição. Antes vinham do render do React (`headFade`), que atualiza em
    // outra cadência — daí a iluminação ficar em descompasso com a subida.
    const liveFade = currentEnvelope.head;
    const combFlicker = combustionFlicker(42.7, time, 1.3);

    if (glowRef.current) {
      glowRef.current.position.set(headX, headY, headZ);
      headOrientation.set(_head.vx, _head.vy, _head.vz).normalize();
      glowRef.current.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, headOrientation);
      const size = (calibration?.particleSizeMultiplier ?? 1) * (appearance === 'compact' ? 0.8 : 1);
      glowRef.current.scale.set(size, size * 3.2, size);
      glowRef.current.visible = liveFade > 0.001;
    }
    if (glowMatRef.current) {
      glowMatRef.current.opacity = Math.min(1, 0.8 * liveFade * combFlicker * (calibration?.hdrMultiplier ?? 1));
    }

    // ── Colored halo ──
    if (haloRef.current) {
      haloRef.current.position.set(headX, headY, headZ);
      haloMatRef.current?.color.copy(colorScratch);
      haloRef.current.scale.setScalar(0.35 + (1 - progress) * 0.25);
      haloRef.current.visible = liveFade > 0.15;
    }
    if (haloMatRef.current) {
      haloMatRef.current.opacity = 0.12 * liveFade;
    }

    // ── Luz moderada da cabeça; o clarão forte fica restrito à ignição/break. ──
    if (headLightRef.current) {
      headLightRef.current.color.copy(colorScratch);
      headLightRef.current.position.set(headX, headY, headZ);
      const worldHeight = Math.max(0, position[1] + headY);
      
      headLightRef.current.intensity = cometLightIntensity(progress, worldHeight, caliber, calibration?.lifetimeMultiplier ?? 1) * combFlicker;
      headLightRef.current.visible = liveFade > 0.02;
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

        if (progress < detachT || !cometEnvelope(detachT, calibration?.lifetimeMultiplier ?? 1).emitting) {
          posArr[i * 3] = 0;
          posArr[i * 3 + 1] = -1000;
          posArr[i * 3 + 2] = 0;
          colArr[i * 3] = colArr[i * 3 + 1] = colArr[i * 3 + 2] = 0;
          sizeArr[i] = 0;
          continue;
        }

        const elapsed = (progress - detachT) * flightTime;
        const dragFactor = Math.pow(drag, elapsed * 60);

        // Ponto de detach pré-calculado (constante no tempo) — sem realocação
        // nem re-solução balística por frame.
        const dOff = i * 6;
        const dX = sparkDetachCache[dOff];
        const dY = sparkDetachCache[dOff + 1];
        const dZ = sparkDetachCache[dOff + 2];
        const dVX = sparkDetachCache[dOff + 3];
        const dVY = sparkDetachCache[dOff + 4];
        const dVZ = sparkDetachCache[dOff + 5];
        const spreadSpeed = 0.3 + hash01(seed) * 1.2;

        let sparkX: number, sparkY: number, sparkZ: number;
        if (ballistics) {
          // A faísca herda a velocidade da cabeça e é ejetada num cone ATRÁS
          // do vetor velocidade (Ohta et al.) — nunca num plano XZ fixo, que é
          // o que fazia o rastro parecer de cabeça pra baixo em tubo inclinado.
          _detachVel.x = dVX; _detachVel.y = dVY; _detachVel.z = dVZ;
          rearwardEjection(_detachVel, spreadAngle, 0.45, _eject, _perpR, _perpU);
          const inherit = 0.28 * dragFactor;
          sparkX = dX + (dVX * inherit + _eject.x * spreadSpeed) * elapsed
            + windX * elapsed * elapsed * 0.3;
          sparkY = dY + (dVY * inherit + _eject.y * spreadSpeed) * elapsed
            - 0.5 * G * elapsed * elapsed;
          sparkZ = dZ + (dVZ * inherit + _eject.z * spreadSpeed) * elapsed
            + windZ * elapsed * elapsed * 0.3;
        } else {
          sparkX = dX + Math.cos(spreadAngle) * spreadSpeed * elapsed * dragFactor + windX * elapsed * elapsed * 0.3;
          sparkY = dY + GRAVITY * elapsed * elapsed * 0.4;
          sparkZ = dZ + Math.sin(spreadAngle) * spreadSpeed * elapsed * dragFactor + windZ * elapsed * elapsed * 0.3;
        }


        if (sparkY < groundLocalY) {
          // Rest on ground — never under terrain.
          sparkY = groundLocalY;
        }


        posArr[i * 3] = sparkX;
        posArr[i * 3 + 1] = sparkY;
        posArr[i * 3 + 2] = sparkZ;

        // Thermal color ramp: orange → red → charcoal (LUT pré-calculada).
        // Vida mais longa (0.7×) + curva de fade suave: antes as faíscas
        // apagavam em ~1/3 do voo e o cometa "sumia" no meio da subida.
        const sparkLife = Math.min(1, elapsed / (0.9 * (calibration?.afterglowMultiplier ?? 1)));
        const lutIdx = ((sparkLife * (THERMAL_LUT_SIZE - 1)) | 0) * 3;
        const sparkle = appearance === 'glitter' ? 0.65 + 0.35 * hash01(seed + Math.floor(time * 18))
          : appearance === 'crackling' ? (hash01(seed + Math.floor(time * 28)) > 0.55 ? 1.4 : 0.25) : 1;
        const sparkFade = Math.max(0, 1 - sparkLife * sparkLife) * sparkle * (calibration?.hdrMultiplier ?? 1);

        // White-hot at detach (first ~12% of life), then comet colour, then thermal cooling.
        const hot = Math.max(0, 1 - sparkLife * 8);
        const cr = colorScratch.r + (1 - colorScratch.r) * hot;
        const cg = colorScratch.g + (1 - colorScratch.g) * hot;
        const cb = colorScratch.b + (0.9 - colorScratch.b) * hot;
        colArr[i * 3] = THREE.MathUtils.lerp(cr, _thermalLut[lutIdx], sparkLife) * sparkFade;
        colArr[i * 3 + 1] = THREE.MathUtils.lerp(cg, _thermalLut[lutIdx + 1], sparkLife) * sparkFade;
        colArr[i * 3 + 2] = THREE.MathUtils.lerp(cb, _thermalLut[lutIdx + 2], sparkLife) * sparkFade;

        
        // Per-particle size
        sizeArr[i] = sizeBase * (1 - sparkLife * 0.5) * (calibration?.particleSizeMultiplier ?? 1) * (appearance === 'compact' ? 0.6 : 1);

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

      const tX = time * 0.2;
      const tZ = time * 0.15;

      for (let i = 0; i < SMOKE_WAKE_COUNT; i++) {
        const spawnProg = smokeWakeSeeds[i * 3];
        const base = i * 3;

        if (progress < spawnProg) {
          sPos[base + 1] = -1000;
          sCol[base] = sCol[base + 1] = sCol[base + 2] = 0;
          continue;
        }

        const smokeAge = (progress - spawnProg) * flightTime;
        if (smokeAge > 1.5) {
          sPos[base + 1] = -1000;
          sCol[base] = sCol[base + 1] = sCol[base + 2] = 0;
          continue;
        }

        const spawnX = smokeSpawnCache[base];
        const spawnY = smokeSpawnCache[base + 1];
        const spawnZ = smokeSpawnCache[base + 2];
        const tOff = i * 4;
        const turbX = fastSin(tX + smokeTurbCache[tOff]) * smokeTurbCache[tOff + 2];
        const turbZ = fastCos(tZ + smokeTurbCache[tOff + 1]) * smokeTurbCache[tOff + 3];

        sPos[base] = spawnX + turbX + windX * smokeAge * 0.5;
        // Smoke drifts upward in world +Y, never below ground.
        sPos[base + 1] = Math.max(groundLocalY, spawnY + smokeAge * 0.15);
        sPos[base + 2] = spawnZ + turbZ + windZ * smokeAge * 0.5;

        const smokeFade = Math.max(0, 1 - smokeAge / 1.5) * 0.09 * (calibration?.smokeOpacityMultiplier ?? 1);
        sCol[base] = 0.3 * smokeFade;
        sCol[base + 1] = 0.25 * smokeFade;
        sCol[base + 2] = 0.2 * smokeFade;
      }


      const smokeGeo = smokePointsRef.current.geometry;
      const smPosAttr = smokeGeo.getAttribute('position') as THREE.BufferAttribute;
      const smColAttr = smokeGeo.getAttribute('color') as THREE.BufferAttribute;
      if (smPosAttr) smPosAttr.needsUpdate = true;
      if (smColAttr) smColAttr.needsUpdate = true;
    }

    lastProgressRef.current = progress;
  });

  const headFade = envelope.head;
  const { headX, headY, headZ } = writeHeadState(progress, _head);
  const screenBlend = useMemo(() => getThreeBlending('screen'), []);
  // launchPitch/launchHeading are now baked into upVec (world-frame trajectory),
  // so the root group is NOT rotated. This guarantees gravity stays in world -Y
  // and prevents sparks/wake from "rotating into the ground" when pitch < 90.

  return (
    <group position={position} renderOrder={50}>
      {/* Ignition flare — aggressive first 3%. Pinned at mortar mouth (local origin),
          which equals world `position` since the group is unrotated. */}
      {progress > 0 && progress < 0.015 && (
        <mesh position={[0, Math.max(0.1, groundLocalY + 0.1), 0]}>
          <sphereGeometry args={[0.12 + progress * 8, 12, 12]} />
          <meshBasicMaterial
            color="#FFEECC"
            transparent
            opacity={0.3 * (1 - progress / 0.015) * (calibration?.flashMultiplier ?? 1)}
            blending={screenBlend.blending}
            blendEquation={screenBlend.blendEquation}
            blendSrc={screenBlend.blendSrc as any}
            blendDst={screenBlend.blendDst as any}
            depthWrite={false}
            depthTest={true}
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
              gl_PointSize = clamp(gl_PointSize, 1.5, 48.0);
              gl_Position = projectionMatrix * mvPosition;
            }
          `}
          fragmentShader={`
            varying vec3 vColor;
            void main() {
              float dist = length(gl_PointCoord - vec2(0.5));
              if (dist > 0.5) discard;
              float alpha = smoothstep(0.5, 0.05, dist);
              float core = smoothstep(0.18, 0.0, dist);
              gl_FragColor = vec4(vColor * (1.0 + core * 1.5), alpha * 0.95);
            }
          `}
          transparent
          depthWrite={false}
          depthTest={true}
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
          depthTest={true}
          sizeAttenuation
        />
      </points>

      {/* Luz dinâmica que acompanha a cabeça (posição/intensidade por frame) */}
      <pointLight
        ref={headLightRef}
        color={color}
        intensity={0}
        distance={6 + caliber}
        decay={2}
      />

      {/* Combustion head glow — flickering white core */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.18, 12, 12]} />
        <meshBasicMaterial
          ref={glowMatRef}
          color="#FFFFDD"
          transparent
          opacity={0.8 * headFade}
          blending={screenBlend.blending}
          blendEquation={screenBlend.blendEquation}
          blendSrc={screenBlend.blendSrc as any}
          blendDst={screenBlend.blendDst as any}
          depthWrite={false}
          depthTest={true}
        />
      </mesh>

      {/* Colored halo ring around head — sempre montado; visibilidade/opacidade
          são dirigidas no useFrame para não descolar da posição da cabeça. */}
      <mesh ref={haloRef} position={[headX, headY, headZ]}>
        <sphereGeometry args={[0.55, 10, 10]} />
        <meshBasicMaterial
          ref={haloMatRef}
          color={color}
          transparent
          opacity={0.12 * headFade}
          blending={screenBlend.blending}
          blendEquation={screenBlend.blendEquation}
          blendSrc={screenBlend.blendSrc as any}
          blendDst={screenBlend.blendDst as any}
          depthWrite={false}
          depthTest={true}
        />
      </mesh>

    </group>
  );
}
