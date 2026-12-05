/**
 * LightingSystem — Adaptive exposure, GI, lens flares, ground reflections,
 * contact shadows, and debug feed. Extracted from SkyCanvas.
 * 
 * Zero-GC: All per-frame allocations eliminated. Pre-allocated vectors/colors
 * are reused via module-level singletons and useRef/useMemo.
 */
import React, { useRef, useMemo, useEffect } from 'react';
import { useRenderCounter } from '@/hooks/useRenderCounter';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { useSceneStore } from '@/store/useSceneStore';
import { setAdaptivePipelineState } from '@/lib/niagaraBlenderRules';
import { updateAdaptiveLOD } from '@/hooks/useLOD';
import {
  getActiveBurstScan,
  getSkyScatterUniforms,
  setAdaptiveExposureValue,
} from './sharedState';

import { setDebugExposure, setDebugBurstLoad, setDebugLOD, setDebugRendererInfo } from '../RenderDebugOverlay';
import { isEnabled } from '@/lib/featureFlags';
import {
  createShL1,
  rankBursts,
  accumulateBurstSH,
  relaxSH,
  type ProbeBurstSample,
} from '@/render/behavior/burstLightProbe';

// ═══ Module-level singletons — Zero-GC reusable objects ═══

// ═══════════════════════════════════════════════════════════════════════
// AdaptiveExposureController
// Uses getEffectById() for O(1) lookups instead of EFFECT_LIBRARY.find()
// ═══════════════════════════════════════════════════════════════════════
export const AdaptiveExposureController = React.forwardRef<THREE.Group, {}>(function AdaptiveExposureController(_props, _ref) {
  useRenderCounter('AdaptiveExposure');

  useFrame(({ gl }, delta) => {
    const scan = getActiveBurstScan();
    const activeBursts = scan.activeBursts;
    let luminance = scan.luminance;

    const burstLoad = THREE.MathUtils.clamp(activeBursts / 6, 0, 1);
    // Total luminance capped at 6.0 — was 15
    luminance = Math.min(luminance * (1 + burstLoad * 0.2), 6.0);

    const exposure = 1 / (1 + Math.min(luminance, 6) * 0.025);
    setAdaptiveExposureValue(exposure);
    setAdaptivePipelineState(exposure, burstLoad);
    setDebugExposure(exposure);
    setDebugBurstLoad(burstLoad);

    const userEV = useSceneStore.getState().settings.exposureCompensation || 0;
    gl.toneMappingExposure = exposure * Math.pow(2, userEV);

    const skyScatter = getSkyScatterUniforms();
    if (skyScatter) {
      if (scan.scatterMax > 0.05) {
        skyScatter.uExplosionScatter.value.copy(scan.scatterColor);
        skyScatter.uScatterIntensity.value = scan.scatterMax;
      } else {
        skyScatter.uScatterIntensity.value *= Math.max(0, 1 - delta * 3);
      }
    }
  });

  return null;
});

// ═══════════════════════════════════════════════════════════════════════
// ContactShadowsLayer — no per-frame work, already clean
// ═══════════════════════════════════════════════════════════════════════
export function ContactShadowsLayer() {
  const s = useSceneStore(st => st.settings);
  if (!s.contactShadowsEnabled) return null;
  return (
    <ContactShadows
      position={[0, 0.01, 0]}
      opacity={s.contactShadowsOpacity}
      scale={80}
      blur={s.contactShadowsBlur}
      far={50}
      resolution={256}
      color="#000000"
    />
  );
}

// ═══════════════════════════════════════════════════════════════════════
// DebugFeed — FPS counter, draw calls, adaptive LOD (already zero-GC)
// ═══════════════════════════════════════════════════════════════════════
export const DebugFeed = React.forwardRef<THREE.Group, {}>(function DebugFeed(_props, _ref) {
  const { gl, camera } = useThree();
  const frameCount = useRef(0);
  const lastTime = useRef(performance.now());
  const _origin = useMemo(() => new THREE.Vector3(0, 100, 0), []);

  useFrame(() => {
    frameCount.current++;
    const now = performance.now();
    if (now - lastTime.current >= 250) {
      const fps = Math.round((frameCount.current * 1000) / (now - lastTime.current));
      frameCount.current = 0;
      lastTime.current = now;
      const info = gl.info.render;
      setDebugRendererInfo(fps, info.calls, info.triangles);
      const dist = Math.round(camera.position.distanceTo(_origin));
      const adaptiveTier = updateAdaptiveLOD(fps);
      setDebugLOD(adaptiveTier, dist);
    }
  });
  return null;
});

// ═══════════════════════════════════════════════════════════════════════
// GlobalIlluminationController — explosion-driven GI probes
// Zero-GC: reuses _giProbeColor instead of compound.color.clone()
// ═══════════════════════════════════════════════════════════════════════
export const GlobalIlluminationController = React.forwardRef<THREE.Group, {}>(function GlobalIlluminationController(_props, _ref) {
  // Local renderer lights and the canonical BurstLightProbeController own
  // illumination; no duplicate scene-wide probe with an independent timer.
  return null;
});

// ═══════════════════════════════════════════════════════════════════════
// BurstLightProbeController — ambiente SH (L1) dirigido pelos bursts mais
// luminosos (flag r_lightprobe_from_bursts). Zero-GC: pool fixo de samples.
// ═══════════════════════════════════════════════════════════════════════
const PROBE_TOP_N = 6;
const PROBE_WINDOW = 1.2; // s de contribuição por burst

export const BurstLightProbeController = React.forwardRef<THREE.Group, {}>(function BurstLightProbeController(_props, _ref) {
  const { scene } = useThree();
  const enabled = isEnabled('r_lightprobe_from_bursts');
  const probeRef = useRef<THREE.LightProbe | null>(null);
  const shCurrent = useMemo(() => createShL1(), []);
  const shTarget = useMemo(() => createShL1(), []);
  const pool = useMemo<ProbeBurstSample[]>(
    () => Array.from({ length: 64 }, () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, intensity: 0 })),
    []
  );
  const samples = useRef<ProbeBurstSample[]>([]);
  const _probeColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    if (!enabled) return;
    const probe = new THREE.LightProbe();
    probe.intensity = 1;
    scene.add(probe);
    probeRef.current = probe;
    return () => {
      scene.remove(probe);
      probeRef.current = null;
    };
  }, [scene, enabled]);

  useFrame((_, delta) => {
    const probe = probeRef.current;
    if (!probe) return;

    const list = samples.current;
    list.length = 0;
    const scan = getActiveBurstScan();

    for (let i = 0; i < scan.illuminatingBursts.length && list.length < pool.length; i++) {
      const burst = scan.illuminatingBursts[i];
      if (burst.burstElapsed > PROBE_WINDOW) continue;
      const decay = 1 - burst.burstElapsed / PROBE_WINDOW;
      _probeColor.set(burst.color);
      const s = pool[list.length];
      s.x = burst.x;
      s.y = burst.y;
      s.z = burst.z;
      s.r = _probeColor.r;
      s.g = _probeColor.g;
      s.b = _probeColor.b;
      s.intensity = decay * decay * burst.energy;
      list.push(s);
    }

    accumulateBurstSH(rankBursts(list, PROBE_TOP_N), shTarget);
    relaxSH(shCurrent, shTarget, delta);

    const c = probe.sh.coefficients;
    c[0].set(shCurrent[0], shCurrent[1], shCurrent[2]);
    c[1].set(shCurrent[3], shCurrent[4], shCurrent[5]);
    c[2].set(shCurrent[6], shCurrent[7], shCurrent[8]);
    c[3].set(shCurrent[9], shCurrent[10], shCurrent[11]);
  });

  return null;
});



// ═══════════════════════════════════════════════════════════════════════
// LensFlareController — cinematic optics on bright bursts
// Zero-GC: reuses _flarePos/_flareColor singletons, uses getEffectById() O(1)
// ═══════════════════════════════════════════════════════════════════════
export const LensFlareController = React.forwardRef<THREE.Group, {}>(function LensFlareController(_props, _ref) {
  // The opening flash belongs to the effect, not a second cinematic overlay.
  return null;
});

// ═══════════════════════════════════════════════════════════════════════
// GroundReflections — wet-floor reflections from explosions
// Zero-GC: uses getEffectById() O(1), reuses uniform color in-place
// ═══════════════════════════════════════════════════════════════════════
export const GroundReflections = React.forwardRef<THREE.Mesh, {}>(function GroundReflections(_props, _ref) {
  const groundStyle = useSceneStore(st => st.settings.groundStyle);
  const waterEnabled = useSceneStore(st => st.settings.waterEnabled);
  const meshRef = useRef<THREE.Mesh>(null);
  const uniformsRef = useRef({
    uWetness: { value: 0.3 },
    uTime: { value: 0 },
    uReflectionColor: { value: new THREE.Color(0.1, 0.15, 0.2) },
    uReflectionIntensity: { value: 0 },
  });

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    // A dedicated water surface replaces the wet-floor overlay in water scenes.
    if (groundStyle === 'sfx-stage' || waterEnabled) {
      meshRef.current.visible = false;
      return;
    }
    meshRef.current.visible = true;
    const u = uniformsRef.current;
    u.uTime.value = getActiveBurstScan().snapshots[0]?.burstElapsed ?? 0;

    let flashIntensity = 0;
    const _reusableColor = u.uReflectionColor.value;
    const scan = getActiveBurstScan();

    for (const burst of scan.illuminatingBursts) {
      if (burst.phase !== 'break') continue;
      // Inverse-square-ish falloff by break height: high shells barely light the ground.
      const h = Math.max(10, burst.y);
      const heightAtt = Math.min(1, (30 / h) * (30 / h));
      const v = burst.intensity * burst.energy * heightAtt;
      if (v > flashIntensity) _reusableColor.set(burst.color);
      flashIntensity = Math.max(flashIntensity, v);
    }

    u.uReflectionIntensity.value = Math.min(0.05, flashIntensity * 0.05);
  });

  return (
    <mesh ref={meshRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[10000, 10000]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.NormalBlending}
        uniforms={uniformsRef.current}
        vertexShader={`
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `}
        fragmentShader={`
          uniform float uWetness;
          uniform float uTime;
          uniform vec3 uReflectionColor;
          uniform float uReflectionIntensity;
          varying vec2 vUv;
          varying vec3 vWorldPos;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1,0)), f.x),
              mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x),
              f.y
            );
          }

          void main() {
            float dist = length(vWorldPos.xz) / 50000.0;
            float distFade = 1.0 - smoothstep(0.0, 1.0, dist);
            float puddle = noise(vWorldPos.xz * 0.01 + uTime * 0.01);
            puddle = smoothstep(0.3, 0.7, puddle) * uWetness;
            float refl = puddle * distFade * uReflectionIntensity;
            gl_FragColor = vec4(uReflectionColor * refl, refl * 0.15);
          }
        `}
      />
    </mesh>
  );
});
