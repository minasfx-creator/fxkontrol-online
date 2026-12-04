import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSceneStore } from '@/store/useSceneStore';
import { getRenderQuality } from '@/render/finish/renderQuality';
import { starRadiance } from '@/render/shaders/starRealism';
import { burstStarLook } from '@/render/shaders/burstStarLook';
import {
  AFTERGLOW_FRAGMENT,
  FLASH_FRAGMENT,
  FLASH_VERTEX,
  SMOKE_FRAGMENT,
  SMOKE_VERTEX,
} from '@/render/shaders/shellBurstShaders';

interface ShellBurstAtmosphereProps {
  color: string;
  progress: number;
  caliber: number;
  pattern: string;
  burnSeconds: number;
}

interface PuffSeed {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  seed: number;
  maxAge: number;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/**
 * Editor atmosphere driven only by the show clock. Unlike the laboratory's
 * incremental particle integrator, scrubbing reconstructs the same frame.
 * It adds no scene light: SkyCanvas' shared burst snapshot owns illumination.
 */
export default function ShellBurstAtmosphere({
  color,
  progress,
  caliber,
  pattern,
  burnSeconds,
}: ShellBurstAtmosphereProps) {
  const groupRef = useRef<THREE.Group>(null);
  const puffRefs = useRef<(THREE.Mesh | null)[]>([]);
  const settings = useSceneStore((state) => state.settings);
  const starLook = useMemo(() => burstStarLook(pattern), [pattern]);
  const baseColor = useMemo(() => new THREE.Color(color), [color]);
  const smokeCount = Math.max(5, Math.round(12 * getRenderQuality().smokeMultiplier));

  const puffs = useMemo<PuffSeed[]>(() => {
    const rand = seededRandom(Math.round(caliber * 1009) + pattern.length * 97);
    return Array.from({ length: smokeCount }, () => {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const sinPhi = Math.sin(phi);
      const radius = caliber * (0.18 + rand() * 0.22);
      return {
        x: sinPhi * Math.cos(theta) * radius,
        y: Math.cos(phi) * radius + caliber * 0.18,
        z: sinPhi * Math.sin(theta) * radius,
        vx: sinPhi * Math.cos(theta) * 0.3,
        vy: 0.2 + rand() * 0.3,
        vz: sinPhi * Math.sin(theta) * 0.3,
        scale: 1.6 + rand() * (1.4 + caliber * 0.25),
        seed: rand(),
        maxAge: 3 + rand() * 5,
      };
    });
  }, [caliber, pattern, smokeCount]);

  const flashUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(color) },
    uIntensity: { value: 0 },
  }), []);

  const afterglowUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(color) },
    uOpacity: { value: 0 },
    uTime: { value: 0 },
    uAfterglowIntensity: { value: 1 },
  }), []);

  const smokeUniforms = useMemo(() => ({
    uSmokeColor: { value: new THREE.Color(0.43, 0.44, 0.46) },
    uSmokeOpacity: { value: 0.045 },
    uTime: { value: 0 },
    uBurstLight: { value: new THREE.Color(color) },
    uBurstLightEnergy: { value: 0 },
    uBurstWorld: { value: new THREE.Vector3() },
    uBacklight: { value: starLook.smokeBacklight },
  }), []);

  const perPuffUniforms = useMemo(() => puffs.map((puff) => ({
    uSmokeColor: smokeUniforms.uSmokeColor,
    uSmokeOpacity: smokeUniforms.uSmokeOpacity,
    uTime: smokeUniforms.uTime,
    uBurstLight: smokeUniforms.uBurstLight,
    uBurstLightEnergy: smokeUniforms.uBurstLightEnergy,
    uBurstWorld: smokeUniforms.uBurstWorld,
    uBacklight: smokeUniforms.uBacklight,
    aAge: { value: 0 },
    aMaxAge: { value: puff.maxAge },
    aScale: { value: puff.scale },
    aSeed: { value: puff.seed },
  })), [puffs, smokeUniforms]);

  useFrame(() => {
    const time = Math.max(0, progress * burnSeconds);
    const clampedProgress = THREE.MathUtils.clamp(progress, 0, 1);
    const energy = Math.max(0, starRadiance(clampedProgress)) * settings.burstFlashIntensity;

    flashUniforms.uColor.value.copy(baseColor);
    const flashWindow = pattern === 'dahlia' ? 0.07 : 0.05;
    const flashFade = Math.max(0, 1 - clampedProgress / flashWindow);
    flashUniforms.uIntensity.value = settings.burstFlashIntensity * flashFade * flashFade * (pattern === 'dahlia' ? 1.2 : 0.9);

    afterglowUniforms.uColor.value.copy(baseColor);
    afterglowUniforms.uTime.value = time;
    afterglowUniforms.uAfterglowIntensity.value = settings.afterglowIntensity;
    const glowFade = Math.max(0, 1 - Math.max(0, clampedProgress - 0.04) / 0.42);
    afterglowUniforms.uOpacity.value = 0.08 * glowFade * glowFade;

    smokeUniforms.uTime.value = time;
    smokeUniforms.uBurstLight.value.copy(baseColor);
    smokeUniforms.uBurstLightEnergy.value = energy * 0.5;
    smokeUniforms.uBacklight.value = starLook.smokeBacklight;
    smokeUniforms.uSmokeOpacity.value = settings.smokeRenderQuality === 'high' ? 0.07 : 0.035;
    if (groupRef.current) groupRef.current.getWorldPosition(smokeUniforms.uBurstWorld.value);

    for (let i = 0; i < puffs.length; i++) {
      const puff = puffs[i];
      const mesh = puffRefs.current[i];
      if (!mesh) continue;
      const age = Math.max(0, time - 0.04);
      const lifeRatio = Math.min(1, age / puff.maxAge);
      const drift = Math.min(age, 8);
      mesh.position.set(
        puff.x + puff.vx * drift + Math.sin(time * 0.35 + puff.seed * 10) * age * 0.025,
        puff.y + puff.vy * drift,
        puff.z + puff.vz * drift + Math.cos(time * 0.28 + puff.seed * 7) * age * 0.025,
      );
      mesh.visible = settings.smokeRenderQuality !== 'off' && progress > 0.025 && age < puff.maxAge;
      perPuffUniforms[i].aAge.value = age;
    }
  });

  return (
    <group ref={groupRef}>
      {progress < (pattern === 'dahlia' ? 0.07 : 0.05) && (
        <mesh scale={(2.5 + caliber * 1.6) * (pattern === 'dahlia' ? 1.3 : 1)} frustumCulled={false} renderOrder={100}>
          <planeGeometry args={[2, 2]} />
          <shaderMaterial
            vertexShader={FLASH_VERTEX}
            fragmentShader={FLASH_FRAGMENT}
            uniforms={flashUniforms}
            transparent
            depthWrite={false}
            depthTest
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      <mesh
        scale={Math.max(0.01, caliber * 1.8 * Math.min(1, progress * 4))}
        visible={progress > 0.025 && progress < 0.5}
        frustumCulled={false}
        renderOrder={46}
      >
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={FLASH_VERTEX}
          fragmentShader={AFTERGLOW_FRAGMENT}
          uniforms={afterglowUniforms}
          transparent
          depthWrite={false}
          depthTest
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {puffs.map((puff, index) => (
        <mesh
          key={`${puff.seed}-${index}`}
          ref={(mesh) => { puffRefs.current[index] = mesh; }}
          visible={false}
          frustumCulled={false}
          renderOrder={45}
        >
          <planeGeometry args={[1, 1]} />
          <shaderMaterial
            vertexShader={SMOKE_VERTEX}
            fragmentShader={SMOKE_FRAGMENT}
            uniforms={perPuffUniforms[index]}
            transparent
            depthWrite={false}
            depthTest
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}
