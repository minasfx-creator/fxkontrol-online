/**
 * NightSkyDome — cheap night gradient behind everything (one sphere, one
 * shader, no textures). Colours come from sceneFinish.NIGHT_SKY and stay far
 * below the bloom threshold, so the sky never glows or hazes the bursts.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSceneStore } from '@/store/useSceneStore';
import { NIGHT_SKY } from '@/render/finish/sceneFinish';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always on the far plane
}
`;

const FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uBand;
uniform float uTop;
uniform float uBrightness;
uniform float uGlow;
uniform float uMax;
varying vec3 vDir;
void main() {
  float e = clamp(vDir.y, -1.0, 1.0);
  float t = clamp(max(e, 0.0) / uTop, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);
  float band = exp(-max(e, 0.0) * 18.0) * uGlow;
  vec3 c = (mix(uHorizon, uZenith, t) + uBand * band) * uBrightness;
  // Below the horizon: fade to the horizon colour (ground covers it anyway)
  if (e < 0.0) c = uHorizon * uBrightness * (1.0 + e * 0.6);
  gl_FragColor = vec4(min(c, vec3(uMax)), 1.0);
}
`;

export default function NightSkyDome() {
  const skyBrightness = useSceneStore((st) => st.settings.skyBrightness);
  const horizonGlow = useSceneStore((st) => st.settings.horizonGlow);
  const meshRef = useRef<THREE.Mesh>(null);

  const uniforms = useMemo(() => ({
    uZenith: { value: new THREE.Vector3(...NIGHT_SKY.zenith) },
    uHorizon: { value: new THREE.Vector3(...NIGHT_SKY.horizon) },
    uBand: { value: new THREE.Vector3(...NIGHT_SKY.horizonBand) },
    uTop: { value: NIGHT_SKY.gradientTop },
    uBrightness: { value: 1 },
    uGlow: { value: 0.6 },
    uMax: { value: NIGHT_SKY.maxLinear },
  }), []);

  uniforms.uBrightness.value = Math.max(0, Math.min(2, skyBrightness ?? 1));
  uniforms.uGlow.value = Math.max(0, Math.min(1, horizonGlow ?? 0.6));

  useFrame(({ camera }) => {
    meshRef.current?.position.copy(camera.position);
  });

  return (
    <mesh ref={meshRef} renderOrder={-1000} frustumCulled={false}>
      <sphereGeometry args={[1000, 32, 16]} />
      <shaderMaterial
        vertexShader={VERT}
        fragmentShader={FRAG}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  );
}
