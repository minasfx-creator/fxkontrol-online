/**
 * GasJetEffect — flame projectors and CO2 jets on the GPU, using the same
 * closed-form particle identity as the water fountains: each slot follows
 * one emitted particle, whose position is evaluated analytically from its
 * emission time. Timeline scrubbing is exact and frame-rate independent.
 *
 * Flame: additive fire (white-yellow core → flame colour → dark red) plus a
 * normal-blended smoke pass at the top. CO2: a dense white plume that sinks a
 * little and disperses downwind. Both follow the project wind.
 */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { windVector } from '@/lib/fountainPhysics';
import { CO2_PROFILE, FLAME_PROFILE, gasLaunchSpeed, type GasJetProfile } from '@/lib/gasJetPhysics';

export type GasJetKind = 'flame' | 'co2';

interface GasJetProps {
  position: [number, number, number];
  color: string;
  kind: GasJetKind;
  /** Seconds since the cue started (may exceed duration: the tail). */
  elapsed: number;
  /** Valve open time (s). */
  duration: number;
  /** Nominal jet height (m). */
  height: number;
  /** Launch heading/pitch of the position (pitch 90 = vertical). */
  heading?: number;
  pitch?: number;
  windSpeed?: number;
  windDirection?: number;
  brightness?: number;
  lowQuality?: boolean;
}

const vertex = /* glsl */ `
uniform float uTime, uDuration, uEmitDt, uV0, uTau, uAccel, uLife0, uLife1, uSpread, uGrowth;
uniform float uPointScale, uSize, uSmoke;
uniform vec3 uDir;
uniform vec2 uWind;
attribute float aSlot;
varying float vAge;
varying float vAlpha;
varying float vSeed;

float hash(float n) { return fract(sin(n) * 43758.5453123); }

void main() {
  float n = floor(uTime / uEmitDt) - aSlot;
  float te = n * uEmitDt;
  float age = uTime - te;
  float r1 = hash(n * 3.71 + 0.13);
  float r2 = hash(n * 5.17 + 1.91);
  float r3 = hash(n * 7.33 + 2.77);
  float r4 = hash(n * 1.97 + 4.41);
  float life = mix(uLife0, uLife1, r1);
  float f = age / life;
  float alive = (te >= 0.0 && te <= uDuration && f <= 1.0) ? 1.0 : 0.0;

  // Launch velocity: along the nozzle, with a random cone.
  vec3 side = normalize(abs(uDir.y) > 0.9 ? cross(uDir, vec3(1.0, 0.0, 0.0)) : cross(uDir, vec3(0.0, 1.0, 0.0)));
  vec3 up2 = cross(side, uDir);
  float ang = r2 * 6.2831853;
  float rad = sqrt(r3) * uSpread;
  vec3 v0 = (uDir + (side * cos(ang) + up2 * sin(ang)) * rad) * uV0 * (0.85 + 0.3 * r4);

  // Linear drag towards the wind + constant vertical acceleration (closed form).
  float e = 1.0 - exp(-age / uTau);
  vec3 air = vec3(uWind.x, 0.0, uWind.y);
  vec3 p = air * age + (v0 - air) * uTau * e;
  p.y = uAccel * uTau * age + (v0.y - uAccel * uTau) * uTau * e;
  // Turbulence grows with age: the column wrinkles and widens.
  float wob = f * f * 0.9 * uV0 * 0.05;
  p.x += sin(uTime * 7.0 + r2 * 40.0 + p.y * 0.9) * wob;
  p.z += cos(uTime * 6.0 + r3 * 40.0 + p.y * 0.8) * wob;
  if (p.y < 0.0) p.y = 0.0;

  vAge = f;
  vSeed = r4;
  vAlpha = alive;
  if (uSmoke > 0.5) {
    // Smoke = the last part of the flame's life, drawn with normal blending.
    vAlpha *= smoothstep(0.55, 0.8, f);
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = uSize * (1.0 + (uGrowth - 1.0) * f) * (0.7 + 0.6 * r1);
  gl_PointSize = alive * max(1.5, size * uPointScale / max(-mv.z, 0.1));
}
`;

const flameFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying float vAge;
varying float vAlpha;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0 || vAlpha <= 0.0) discard;
  float soft = exp(-d * 2.5);
  // White-yellow at the nozzle, the flame colour in the body, dark red at the tip.
  vec3 core = vec3(1.0, 0.95, 0.75);
  vec3 tip = uColor * vec3(0.55, 0.18, 0.1) + vec3(0.25, 0.04, 0.0);
  vec3 body = min(uColor * 1.15 + vec3(0.08, 0.04, 0.0), vec3(1.0));
  vec3 col = vAge < 0.18 ? mix(core, body, vAge / 0.18) : mix(body, tip, smoothstep(0.18, 0.75, vAge));
  float fade = (1.0 - smoothstep(0.55, 0.85, vAge)) * (0.75 + 0.5 * vSeed);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), soft * fade * vAlpha * uIntensity * 0.2);
}
`;

const smokeFragment = /* glsl */ `
uniform float uIntensity;
varying float vAge;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0 || vAlpha <= 0.0) discard;
  float a = exp(-d * 2.0) * (1.0 - smoothstep(0.8, 1.0, vAge)) * 0.22;
  gl_FragColor = vec4(vec3(0.16, 0.15, 0.15), a * vAlpha * uIntensity);
}
`;

const co2Fragment = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying float vAge;
varying float vAlpha;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0 || vAlpha <= 0.0) discard;
  // Dense near the nozzle, thinning as it spreads.
  float density = mix(0.16, 0.0, smoothstep(0.0, 1.0, vAge)) * (0.7 + 0.6 * vSeed);
  float soft = exp(-d * 1.8);
  vec3 col = mix(vec3(1.0), uColor, 0.25) * mix(1.0, 0.85, vAge);
  gl_FragColor = vec4(col, soft * density * vAlpha * uIntensity);
}
`;

function material(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, additive: boolean) {
  // Colour is added (fire) or blended (smoke, CO2), but the target's alpha is
  // left alone: hundreds of overlapping particles pushed it past 1 and the
  // composited canvas showed inverted hues (cyan inside a red flame).
  return new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader, uniforms,
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

/** Nozzle direction: pitch from the horizon, heading as the position pins draw it. */
function nozzleDirection(heading: number, pitch: number): THREE.Vector3 {
  const h = (heading * Math.PI) / 180;
  const p = (pitch * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(h) * Math.cos(p), Math.sin(p), Math.sin(h) * Math.cos(p)).normalize();
}

export default function GasJetEffect({
  position, color, kind, elapsed, duration, height, heading = 0, pitch = 90,
  windSpeed = 0, windDirection = 0, brightness = 1, lowQuality = false,
}: GasJetProps) {
  const { camera, gl } = useThree();
  const profile: GasJetProfile = kind === 'flame' ? FLAME_PROFILE : CO2_PROFILE;
  const v0 = useMemo(() => gasLaunchSpeed(height, profile), [height, profile]);
  const count = useMemo(() => {
    const perSecond = kind === 'flame' ? 700 : 380;
    const n = Math.round(perSecond * profile.life[1] * (lowQuality ? 0.5 : 1));
    return Math.max(120, Math.min(1600, n));
  }, [kind, profile, lowQuality]);

  const geometry = useMemo(() => {
    const slots = new Float32Array(count);
    for (let i = 0; i < count; i++) slots[i] = i;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), height * 2 + 20);
    return g;
  }, [count, height]);

  const colorObj = useMemo(() => new THREE.Color(color), [color]);
  const uniforms = () => ({
    uTime: { value: 0 }, uDuration: { value: duration }, uEmitDt: { value: profile.life[1] / count },
    uV0: { value: v0 }, uTau: { value: profile.tau }, uAccel: { value: profile.accel },
    uLife0: { value: profile.life[0] }, uLife1: { value: profile.life[1] },
    uSpread: { value: profile.spread }, uGrowth: { value: profile.growth },
    uPointScale: { value: 800 }, uSize: { value: kind === 'flame' ? 0.55 + height * 0.04 : 0.6 + height * 0.05 },
    uSmoke: { value: 0 }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uWind: { value: new THREE.Vector2() },
    uColor: { value: colorObj }, uIntensity: { value: 1 },
  });

  const [mainMat, smokeMat] = useMemo(() => {
    const main = kind === 'flame' ? material(flameFragment, uniforms(), true) : material(co2Fragment, uniforms(), false);
    const smokeU = uniforms();
    smokeU.uSmoke.value = 1;
    const smoke = material(smokeFragment, smokeU, false);
    return [main, smoke];
    // Uniform values are refreshed every frame; rebuild only on structural change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, count]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => { mainMat.dispose(); smokeMat.dispose(); }, [mainMat, smokeMat]);

  const dir = useMemo(() => nozzleDirection(heading, pitch), [heading, pitch]);
  const wind = useMemo(() => windVector(windSpeed, windDirection), [windSpeed, windDirection]);

  useFrame(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const fov = persp.isPerspectiveCamera ? persp.fov : 50;
    const pointScale = gl.domElement.height / (2 * Math.tan((fov * Math.PI) / 360));
    for (const m of [mainMat, smokeMat]) {
      const u = m.uniforms;
      u.uTime.value = elapsed;
      u.uDuration.value = duration;
      u.uEmitDt.value = profile.life[1] / count;
      u.uV0.value = v0;
      (u.uDir.value as THREE.Vector3).copy(dir);
      (u.uWind.value as THREE.Vector2).set(wind.x, wind.z);
      u.uPointScale.value = pointScale;
      u.uSize.value = kind === 'flame' ? 0.55 + height * 0.04 : 0.6 + height * 0.05;
      u.uColor.value = colorObj;
      u.uIntensity.value = brightness;
    }
  });

  return (
    <group position={position}>
      <points geometry={geometry} material={mainMat} frustumCulled={false} renderOrder={kind === 'flame' ? 108 : 107} />
      {kind === 'flame' && <points geometry={geometry} material={smokeMat} frustumCulled={false} renderOrder={106} />}
    </group>
  );
}
