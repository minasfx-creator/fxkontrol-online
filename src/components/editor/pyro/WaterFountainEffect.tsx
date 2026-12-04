/**
 * WaterFountainEffect — choreographed water jet lit by an underwater LED.
 *
 * Look and behaviour come from the Réveillon Pampulha simulation (render v12)
 * checked against the Geiser footage:
 *  - saturated LED point at the nozzle and a coloured pool of light on the water;
 *  - column brightest at the base, fading with height;
 *  - the top breaks up into spray/mist that takes the LED colour (wide halo)
 *    and drifts with the wind;
 *  - long reflection on the water, broken irregularly (no stripes);
 *  - pump latency (time to 90 % height) and servo-limited tilting nozzles.
 *
 * Every droplet is evaluated in the vertex shader from closed-form linear-drag
 * ballistics (see lib/fountainPhysics), keyed by its emission time. Nothing is
 * simulated step by step, so scrubbing and seeking are exact and a swinging
 * nozzle draws the real arc of water it left behind.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  G, JET_TAU, SPRAY_TAU, apexHeight, apexTime, horizontalAt, launchSpeedForHeight, leanAt,
  pumpRateConstant, pumpSpeedFraction, windVector, lineDirection,
} from '@/lib/fountainPhysics';
import type { FountainKind } from '@/data/fountainEffects';

export interface WaterFountainProps {
  position: [number, number, number];
  color: string;
  kind: FountainKind;
  /** Seconds since the cue started. */
  elapsed: number;
  /** Seconds the pump stays on. */
  duration: number;
  /** Target jet height (m). */
  height: number;
  /** Compass heading of the nozzle line; positive lean points to heading + 90°. */
  lineHeading?: number;
  leanFrom?: number;
  leanTo?: number;
  swingDeg?: number;
  swingPeriod?: number;
  /** Pump response: seconds until 90 % of the height. */
  rampS: number;
  windSpeed?: number;
  windDirection?: number;
  brightness?: number;
  lowQuality?: boolean;
  /** Draw the reflection over a water surface at the nozzle level. */
  reflection?: boolean;
}

const KIND_CODE: Record<FountainKind, number> = { v: 0, x: 0, central: 0, fan: 1, curtain: 2 };
const FAN_JETS = 5;
const FAN_SPREAD_DEG = 12;
const CURTAIN_JETS = 9;
const CURTAIN_SPACING = 0.7;
const BREAKUP = 0.82; // fraction of the apex time where the core breaks into spray

const dropletVertex = /* glsl */ `
uniform float uTime, uDuration, uEmitDt, uV0, uTau, uSprayTau, uRamp, uKappa;
uniform float uLeanFrom, uLeanTo, uServoRate, uSwingAmp, uSwingPeriod;
uniform vec2 uLineDir, uWind;
uniform float uHeight, uSubCount, uFanSpread, uCurtainSpacing, uKind, uBreakup;
uniform float uMirror, uPointScale, uSize;
// Core pool: the first uCoreSlots slots sample only the rising column, densely.
uniform float uCoreSlots, uCoreDt;
attribute float aSlot;
attribute float aSub;
varying float vAlpha;
varying float vBright;
varying float vMist;

float hash(float n) { return fract(sin(n) * 43758.5453123); }

float leanAtTime(float t) {
  float d = uLeanTo - uLeanFrom;
  float lean = uLeanFrom + sign(d) * min(abs(d), uServoRate * max(t, 0.0));
  if (uSwingPeriod > 0.001) lean += uSwingAmp * sin(6.2831853 * t / uSwingPeriod);
  return lean;
}

void main() {
  // Each slot follows one droplet: n is its global emission index.
  bool core = aSlot < uCoreSlots;
  float dt = core ? uCoreDt : uEmitDt;
  float slot = core ? aSlot : aSlot - uCoreSlots;
  float n = floor(uTime / dt) - slot;
  float te = n * dt;
  float age = uTime - te;
  float alive = (te >= 0.0 && te <= uDuration) ? 1.0 : 0.0;

  float id = n * 7.131 + aSub * 131.7 + (core ? 0.5 : 0.0);
  float r1 = hash(id);
  float r2 = hash(id + 1.71);
  float r3 = hash(id + 3.13);
  float r4 = hash(id + 5.97);

  float s = 1.0 - exp(-uKappa * te / max(uRamp, 0.001));
  float sub = aSub - (uSubCount - 1.0) * 0.5;
  float lean = leanAtTime(te);
  if (uKind > 0.5 && uKind < 1.5) lean += sub * uFanSpread;
  float lr = radians(lean) + (r2 - 0.5) * 0.03;
  vec2 side = vec2(-uLineDir.y, uLineDir.x);
  float speed = uV0 * s * (1.0 + (r1 - 0.5) * 0.04);
  vec3 dir = normalize(vec3(sin(lr) * uLineDir.x, cos(lr), sin(lr) * uLineDir.y) + vec3(side.x, 0.0, side.y) * (r3 - 0.5) * 0.03);
  float vy = speed * dir.y;
  vec2 vh = vec2(dir.x, dir.z) * speed;

  // Phase 1: coherent core.
  float tApex = uTau * log(1.0 + max(vy, 0.0) / (9.81 * uTau));
  float tb = tApex * uBreakup * (0.8 + 0.4 * r4);
  float a1 = min(age, tb);
  float a2 = max(age - tb, 0.0);
  float e1 = 1.0 - exp(-a1 / uTau);
  float y = (vy + 9.81 * uTau) * uTau * e1 - 9.81 * uTau * a1;
  vec2 h = uWind * a1 + (vh - uWind) * uTau * e1;

  // Phase 2: spray — short drag time, so it hangs, spreads and drifts with the wind.
  float k = exp(-a1 / uTau);
  float vy1 = (vy + 9.81 * uTau) * k - 9.81 * uTau + (r4 - 0.5) * speed * 0.08;
  vec2 vh1 = uWind + (vh - uWind) * k + vec2(r2 - 0.5, r3 - 0.5) * speed * 0.16;
  float e2 = 1.0 - exp(-a2 / uSprayTau);
  y += (vy1 + 9.81 * uSprayTau) * uSprayTau * e2 - 9.81 * uSprayTau * a2;
  h += uWind * a2 + (vh1 - uWind) * uSprayTau * e2;

  if (uKind > 1.5) h += uLineDir * sub * uCurtainSpacing;
  if (y < 0.0) alive = 0.0;
  if (core && a2 > 0.0) alive = 0.0; // the spray pool takes over after break-up

  float mist = a2 > 0.0 ? smoothstep(0.0, 1.0, a2 / (uSprayTau * 4.0)) : 0.0;
  vec3 p = vec3(h.x, y, h.y);
  float hf = clamp(y / max(uHeight, 0.1), 0.0, 1.0);
  vBright = 0.22 + 0.78 * pow(1.0 - hf, 1.6);
  vMist = mist;
  vAlpha = alive * (1.0 - mist * 0.82) * (a2 > 0.0 ? 0.85 : 1.25);

  if (uMirror > 0.5) {
    // Long reflection, broken irregularly by the ripples.
    p.y = -y * 1.35;
    p.x += sin(y * 1.7 + uTime * 2.3 + r1 * 6.0) * 0.3;
    float band = hash(floor(y * 1.3 + uTime * 1.7) + r1 * 3.0);
    vAlpha *= 0.3 * step(0.35, band) * (1.0 - hf * 0.5);
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = uSize * (core ? 0.6 : 1.0) * (1.0 + mist * 6.0) * (0.7 + 0.6 * r1);
  gl_PointSize = alive * max(1.3, size * uPointScale / max(-mv.z, 0.1));
}
`;

const dropletFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying float vAlpha;
varying float vBright;
varying float vMist;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0 || vAlpha <= 0.0) discard;
  // Core droplets are crisp; mist is a wide, faint haze.
  float soft = mix(exp(-d * 3.0), exp(-d * 1.4) * 0.35, vMist);
  // Water catches a little white near the nozzle; the mist keeps the LED hue.
  vec3 col = mix(uColor, vec3(1.0), 0.16 * (1.0 - vMist)) * vBright;
  gl_FragColor = vec4(col, soft * vAlpha * uIntensity);
}
`;

const glowVertex = /* glsl */ `
uniform float uPointScale, uSize;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(2.0, uSize * uPointScale / max(-mv.z, 0.1));
}
`;

const glowFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity, uCore;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0) discard;
  float a = exp(-d * 4.0) + uCore * exp(-d * 40.0);
  gl_FragColor = vec4(mix(uColor, vec3(1.0), uCore * exp(-d * 40.0) * 0.5), a * uOpacity);
}
`;

const poolFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec2 c = vUv - 0.5;
  float d = dot(c, c) * 4.0;
  gl_FragColor = vec4(uColor, exp(-d * 3.5) * uOpacity * step(d, 1.0));
}
`;
const poolVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

function additive(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

export default function WaterFountainEffect({
  position, color, kind, elapsed, duration, height, lineHeading = 0,
  leanFrom = 0, leanTo = 0, swingDeg = 0, swingPeriod = 0, rampS,
  windSpeed = 0, windDirection = 0, brightness = 1, lowQuality = false, reflection = false,
}: WaterFountainProps) {
  const { camera, gl } = useThree();

  const subCount = kind === 'fan' ? FAN_JETS : kind === 'curtain' ? CURTAIN_JETS : 1;
  const v0 = useMemo(() => launchSpeedForHeight(height, JET_TAU), [height]);
  const kappa = useMemo(() => pumpRateConstant(height, JET_TAU), [height]);
  // History window: core flight up to break-up plus the spray falling at ≈ G·SPRAY_TAU.
  const historyS = useMemo(() => apexTime(v0, JET_TAU) + height / (G * SPRAY_TAU) + 0.4, [v0, height]);
  const share = subCount === 1 ? 1 : kind === 'fan' ? 0.45 : 0.3;
  const q = lowQuality ? 0.5 : 1;
  // Spray pool: covers the whole time water is airborne.
  const sprayPerJet = useMemo(
    () => Math.max(100, Math.round(Math.min(1400, Math.max(450, historyS * 140)) * share * q)),
    [historyS, share, q],
  );
  // Core pool: only the rising column up to break-up, sampled densely so it reads as a stream.
  const coreWindow = useMemo(() => apexTime(v0, JET_TAU) * BREAKUP * 1.25 + 0.05, [v0]);
  const corePerJet = useMemo(
    () => Math.max(80, Math.round(Math.min(700, coreWindow * 320) * share * q)),
    [coreWindow, share, q],
  );
  const perJet = sprayPerJet + corePerJet;

  const geometry = useMemo(() => {
    const total = perJet * subCount;
    const slots = new Float32Array(total);
    const subs = new Float32Array(total);
    for (let j = 0; j < subCount; j++) {
      for (let i = 0; i < perJet; i++) { slots[j * perJet + i] = i; subs[j * perJet + i] = j; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));
    g.setAttribute('aSub', new THREE.BufferAttribute(subs, 1));
    // Droplets are placed by the shader: never cull on the zero-filled position buffer.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), height * 3 + 40);
    return g;
  }, [perJet, subCount, height]);

  const colorObj = useMemo(() => new THREE.Color(color), [color]);

  const [jetMat, mirrorMat] = useMemo(() => {
    const make = (mirror: number) => additive(dropletVertex, dropletFragment, {
      uTime: { value: 0 }, uDuration: { value: duration }, uEmitDt: { value: historyS / sprayPerJet },
      uCoreSlots: { value: corePerJet }, uCoreDt: { value: coreWindow / corePerJet },
      uV0: { value: v0 }, uTau: { value: JET_TAU }, uSprayTau: { value: SPRAY_TAU },
      uRamp: { value: rampS }, uKappa: { value: kappa },
      uLeanFrom: { value: leanFrom }, uLeanTo: { value: leanTo }, uServoRate: { value: 40 },
      uSwingAmp: { value: swingDeg }, uSwingPeriod: { value: swingPeriod },
      uLineDir: { value: new THREE.Vector2(1, 0) }, uWind: { value: new THREE.Vector2(0, 0) },
      uHeight: { value: height }, uSubCount: { value: subCount },
      uFanSpread: { value: FAN_SPREAD_DEG }, uCurtainSpacing: { value: CURTAIN_SPACING },
      uKind: { value: KIND_CODE[kind] }, uBreakup: { value: BREAKUP },
      uMirror: { value: mirror }, uPointScale: { value: 800 }, uSize: { value: kind === 'curtain' ? 0.11 : 0.15 },
      uColor: { value: colorObj }, uIntensity: { value: 1 },
    });
    const mirror = make(1);
    // The reflection lies under the water surface: draw it over the water mesh.
    mirror.depthTest = false;
    return [make(0), mirror];
    // Uniform values are refreshed every frame below; rebuild only on structural change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perJet, subCount, kind]);

  const ledMat = useMemo(() => additive(glowVertex, glowFragment, {
    uColor: { value: colorObj }, uOpacity: { value: 1 }, uCore: { value: 1 },
    uPointScale: { value: 800 }, uSize: { value: 1.4 },
  }), [colorObj]);
  const haloMat = useMemo(() => additive(glowVertex, glowFragment, {
    uColor: { value: colorObj }, uOpacity: { value: 0.2 }, uCore: { value: 0 },
    uPointScale: { value: 800 }, uSize: { value: height * 0.7 },
  }), [colorObj, height]);
  const poolMat = useMemo(() => additive(poolVertex, poolFragment, {
    uColor: { value: colorObj }, uOpacity: { value: 0.55 },
  }), [colorObj]);

  const pointGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));
    return g;
  }, []);
  const haloRef = useRef<THREE.Points>(null);

  useEffect(() => () => {
    geometry.dispose();
  }, [geometry]);
  useEffect(() => () => {
    jetMat.dispose(); mirrorMat.dispose();
  }, [jetMat, mirrorMat]);
  useEffect(() => () => { ledMat.dispose(); haloMat.dispose(); poolMat.dispose(); }, [ledMat, haloMat, poolMat]);
  useEffect(() => () => pointGeo.dispose(), [pointGeo]);

  const lineDir = useMemo(() => lineDirection(lineHeading), [lineHeading]);
  const wind = useMemo(() => windVector(windSpeed, windDirection), [windSpeed, windDirection]);

  useFrame(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const fov = persp.isPerspectiveCamera ? persp.fov : 50;
    const pointScale = gl.domElement.height / (2 * Math.tan((fov * Math.PI) / 360));
    const ledOn = elapsed >= 0 && elapsed <= duration;
    const intensity = (ledOn ? 1 : 0.12) * brightness;

    for (const m of [jetMat, mirrorMat]) {
      const u = m.uniforms;
      u.uTime.value = elapsed;
      u.uDuration.value = duration;
      u.uEmitDt.value = historyS / sprayPerJet;
      u.uCoreSlots.value = corePerJet;
      u.uCoreDt.value = coreWindow / corePerJet;
      u.uV0.value = v0;
      u.uKappa.value = kappa;
      u.uRamp.value = rampS;
      u.uHeight.value = height;
      u.uLeanFrom.value = leanFrom;
      u.uLeanTo.value = leanTo;
      u.uSwingAmp.value = swingDeg;
      u.uSwingPeriod.value = swingPeriod;
      (u.uLineDir.value as THREE.Vector2).set(lineDir.x, lineDir.z);
      (u.uWind.value as THREE.Vector2).set(wind.x, wind.z);
      u.uPointScale.value = pointScale;
      u.uColor.value = colorObj;
      u.uIntensity.value = intensity;
    }

    ledMat.uniforms.uPointScale.value = pointScale;
    ledMat.uniforms.uOpacity.value = ledOn ? brightness : 0;
    poolMat.uniforms.uOpacity.value = (ledOn ? 0.55 : 0) * brightness;

    // Mist halo at the current top of the jet (follows the pump ramp, lean and wind).
    const s = pumpSpeedFraction(Math.min(elapsed, duration), rampS, kappa);
    const lean = (leanAt(Math.min(elapsed, duration), { leanFrom, leanTo, swingDeg, swingPeriod }) * Math.PI) / 180;
    const vy = v0 * s * Math.cos(lean);
    const vh = v0 * s * Math.sin(lean);
    const top = apexHeight(vy, JET_TAU);
    const ta = apexTime(vy, JET_TAU);
    const along = horizontalAt(vh, ta, JET_TAU);
    const halo = haloRef.current;
    if (halo) {
      halo.position.set(
        lineDir.x * along + horizontalAt(0, ta, JET_TAU, wind.x),
        top * 0.92,
        lineDir.z * along + horizontalAt(0, ta, JET_TAU, wind.z),
      );
    }
    haloMat.uniforms.uPointScale.value = pointScale;
    haloMat.uniforms.uSize.value = Math.max(3, top * 0.75) * (kind === 'curtain' ? 1.6 : 1);
    const pumping = elapsed <= duration ? 1 : Math.max(0, 1 - (elapsed - duration) / 1.5);
    haloMat.uniforms.uOpacity.value = 0.16 * pumping * brightness * Math.min(1, top / Math.max(1, height));
  });

  const poolRadius = 2.5 + height * 0.12;
  const curtainWidth = kind === 'curtain' ? (CURTAIN_JETS - 1) * CURTAIN_SPACING : 0;
  const lineAngle = Math.atan2(-lineDir.z, lineDir.x);

  return (
    <group position={position}>
      <points geometry={geometry} material={jetMat} frustumCulled={false} renderOrder={110} />
      {reflection && <points geometry={geometry} material={mirrorMat} frustumCulled={false} renderOrder={105} />}
      <points geometry={pointGeo} material={ledMat} position={[0, 0.08, 0]} renderOrder={112} />
      <points ref={haloRef} geometry={pointGeo} material={haloMat} renderOrder={111} />
      <mesh rotation={[-Math.PI / 2, 0, lineAngle]} position={[0, 0.03, 0]} material={poolMat} renderOrder={104}>
        <planeGeometry args={[poolRadius * 2 + curtainWidth, poolRadius * 2]} />
      </mesh>
    </group>
  );
}
