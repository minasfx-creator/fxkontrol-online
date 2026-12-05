/**
 * PyroEffect — draws one cue's particles (built by pyroBuild) on the GPU.
 *
 * Three instanced point draws:
 *  - heads: stars without a tail, one vertex each;
 *  - tailed: each star plus S spark samples. Sample k is the spark the star
 *    shed k emission steps ago: its birth position is the star's closed-form
 *    position at that moment, and it then drifts on its own (comet tails
 *    stay on the path, charcoal sparks fall, brocade hangs, glitter twinkles);
 *  - matte: smoke, confetti, bubbles and snow, normally blended.
 *
 * Nothing is simulated frame to frame: the playhead (uTime) is the only
 * input, so scrubbing, pausing and replaying are exact.
 */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLOW_STRIDE, MATTE_STRIDE, type PyroBatch } from '@/lib/pyro/pyroBuild';
import type { Wind2 } from '@/lib/pyro/pyroMotion';

const MOTION = /* glsl */ `
uniform vec2 uWind;
const float G = 9.81;
vec3 motion(vec3 p0, vec3 v0, float tau, float g, float t) {
  vec3 vt = vec3(uWind.x, -G * g * tau, uWind.y);
  return p0 + vt * t + (v0 - vt) * tau * (1.0 - exp(-t / tau));
}
vec3 velocity(vec3 v0, float tau, float g, float t) {
  vec3 vt = vec3(uWind.x, -G * g * tau, uWind.y);
  return vt + (v0 - vt) * exp(-t / tau);
}
float hash(float n) { return fract(sin(n) * 43758.5453123); }
`;

const glowVertex = /* glsl */ `
uniform float uTime, uPointScale, uIntensity, uSamples;
uniform float uMirror, uWaterY;
attribute float aK;
attribute vec4 aA; // t0, life, tau, g
attribute vec4 aB; // p0, size
attribute vec4 aC; // v0, seed
attribute vec4 aD; // colour, flags
attribute vec4 aE; // colour after the change, change point
attribute vec4 aF; // tail colour, tail life
varying vec3 vColor;
varying float vAlpha;
varying float vFlash;
${MOTION}

void main() {
  float t0 = aA.x, life = aA.y, tau = aA.z, g = aA.w;
  float age = uTime - t0;
  float f = age / life;
  float flags = aD.w;
  float mode = mod(flags, 4.0);
  float tailCode = mod(floor(flags / 4.0), 4.0);
  float isFlash = mod(floor(flags / 16.0), 2.0);
  float noHead = mod(floor(flags / 32.0), 2.0);
  float ember = mod(floor(flags / 64.0), 2.0);
  float flutter = mod(floor(flags / 128.0), 2.0);
  float seed = aC.w;

  vec3 starCol = mix(aD.rgb, aE.rgb, clamp((f - aE.w) / 0.06, 0.0, 1.0));
  vec3 pos = vec3(0.0);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float size = 0.0;

  if (aK < 0.5) {
    if (age >= 0.0 && age <= life && noHead < 0.5) {
      pos = motion(aB.xyz, aC.xyz, tau, g, age);
      if (flutter > 0.5) {
        // Falling leaves: each point sways on its own as it drifts down.
        float sway = smoothstep(0.1, 0.5, f) * 2.2;
        pos.x += sin(age * (2.2 + seed * 1.8) + seed * 50.0) * sway;
        pos.z += cos(age * (1.7 + seed * 1.5) + seed * 31.0) * sway;
      }
      size = aB.w;
      col = starCol;
      if (isFlash > 0.5) {
        // Burst / muzzle flash: a short, wide, very bright glow.
        alpha = exp(-f * 3.5) * (1.0 - smoothstep(0.85, 1.0, f));
        size *= 0.7 + 0.5 * f;
        col *= 4.0;
        if (mode == 1.0) alpha *= step(0.5, fract(age * 11.0 + seed));
      } else {
        alpha = smoothstep(0.0, 0.02, f) * (1.0 - smoothstep(0.8, 1.0, f));
        // Ignition: stars light white-hot, then show their colour.
        col = mix(col, vec3(1.0, 0.95, 0.85), (1.0 - smoothstep(0.0, 0.12, f)) * 0.6);
        if (ember > 0.5) col = mix(col, col * vec3(1.0, 0.45, 0.18), smoothstep(0.55, 1.0, f));
        if (mode == 1.0) {
          // Strobe: hard on/off flashes, white-hot while on.
          float on = step(0.55, fract(age * (8.0 + seed * 6.0) + seed));
          alpha *= on;
          col = mix(col, vec3(1.0), 0.5) * 2.0;
        } else if (mode == 2.0 && f > 0.62) {
          // Crackle: the star bursts into micro-reports before it dies.
          float k = floor(uTime * 34.0);
          float pop = step(0.62, hash(k + seed * 913.0));
          pos += (vec3(hash(k + seed * 17.0), hash(k * 1.3 + seed * 29.0), hash(k * 1.7 + seed * 41.0)) - 0.5) * size * 4.0;
          col = vec3(1.0, 0.95, 0.8) * 3.0;
          alpha *= pop;
          size *= 0.6;
        } else if (mode == 3.0) {
          alpha *= 0.45 + 0.55 * step(0.35, hash(floor(uTime * 26.0) + seed * 1000.0));
        }
      }
    }
  } else {
    float tl = aF.w;
    float dt = tl / uSamples;
    float n = floor(age / dt) - (aK - 1.0);
    float te = (n + hash(n * 1.37 + seed * 91.0)) * dt;
    float sAge = age - te;
    if (tl > 0.0 && te >= 0.0 && te <= life && sAge >= 0.0 && sAge <= tl) {
      vec3 pp = motion(aB.xyz, aC.xyz, tau, g, te);
      vec3 pv = velocity(aC.xyz, tau, g, te);
      float sf = sAge / tl;
      vec3 jit = vec3(hash(n + seed * 13.1), hash(n * 1.7 + seed * 7.3), hash(n * 2.3 + seed * 3.7)) - 0.5;
      float baseSize = max(aB.w, 0.6);
      if (tailCode == 0.0) {
        // Comet: the glowing wake stays on the path.
        pos = motion(pp, pv * 0.05 + jit * 0.4, 0.1, 0.0, sAge);
        size = baseSize * (0.9 - 0.6 * sf);
        alpha = pow(1.0 - sf, 1.6) * 0.75;
        col = mix(starCol, aF.rgb, 0.5) * 1.2;
      } else if (tailCode == 1.0) {
        // Charcoal / silver sparks: shed, slow down, fall.
        pos = motion(pp, pv * 0.12 + jit * 2.5, 0.25, 0.6, sAge);
        size = baseSize * 0.32 * (0.6 + 0.4 * hash(n * 3.1 + seed));
        alpha = (1.0 - sf) * 0.9;
        col = aF.rgb * mix(1.3, 0.6, sf);
      } else if (tailCode == 2.0) {
        // Brocade / willow: long-burning sparks that hang and cool to red.
        pos = motion(pp, pv * 0.05 + jit * 1.2, 0.5, 0.25, sAge);
        size = baseSize * 0.36 * (0.7 + 0.3 * hash(n * 2.9 + seed));
        alpha = (1.0 - sf * sf) * 0.8;
        col = mix(aF.rgb * 1.3, aF.rgb * vec3(0.9, 0.38, 0.12), sf);
      } else {
        // Glitter: sparks that flash on and off as they fall.
        pos = motion(pp, pv * 0.1 + jit * 2.0, 0.3, 0.5, sAge);
        size = baseSize * 0.34;
        alpha = (1.0 - sf) * step(0.45, hash(floor(uTime * 22.0) + n * 7.0 + seed * 311.0)) * 1.4;
        col = aF.rgb * 1.5;
      }
      if (pos.y < 0.0) alpha = 0.0;
    }
  }

  if (uMirror > 0.5) {
    // Reflection on the water: mirrored about the surface, broken by ripples.
    float depth = pos.y - uWaterY;
    if (depth <= 0.0) alpha = 0.0;
    pos.y = uWaterY - depth;
    float wave = sin(pos.x * 0.35 + uTime * 1.7) + sin(pos.z * 0.5 - uTime * 1.3);
    pos.x += wave * depth * 0.012;
    pos.y += sin(pos.x * 0.9 + uTime * 2.3) * depth * 0.02;
    float shred = step(0.35, hash(floor(uTime * 9.0) + floor(pos.x * 0.6) * 7.0 + floor(pos.y * 0.6) * 13.0));
    alpha *= 0.38 * shred * exp(-depth / 160.0);
    size *= 1.3;
  }
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vec4 clip = projectionMatrix * mv;
  if (uMirror > 0.5) {
    // Draw the reflection on the water surface itself, along the same camera
    // ray: the same pixel, but at the water's depth, so the opaque water does
    // not hide it while banks and boats in front of the water still do.
    vec3 wp = (modelMatrix * vec4(pos, 1.0)).xyz;
    float surface = uWaterY + modelMatrix[3].y + 0.15;
    vec3 ray = wp - cameraPosition;
    if (cameraPosition.y <= surface || ray.y > -1e-4) alpha = 0.0;
    else clip = projectionMatrix * viewMatrix * vec4(cameraPosition + ray * ((surface - cameraPosition.y) / ray.y), 1.0);
  }

  vFlash = isFlash;
  if (alpha <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    vColor = vec3(0.0);
    return;
  }
  gl_Position = clip;
  float px = size * uPointScale / max(-mv.z, 0.1);
  // Far away stars keep a visible pixel; their light is spread, not added.
  if (px < 2.0) { alpha *= max(px, 0.35) / 2.0; px = 2.0; }
  gl_PointSize = min(px, 320.0);
  vAlpha = alpha * uIntensity;
  vColor = col;
}
`;

const glowFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vFlash;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d2 = dot(c, c) * 4.0;
  if (d2 > 1.0 || vAlpha <= 0.0) discard;
  if (vFlash > 0.5) {
    float a = exp(-d2 * 3.0);
    gl_FragColor = vec4(vColor * a, a * vAlpha);
    return;
  }
  // Hot white core inside the coloured glow (HDR: the core feeds the bloom).
  float core = exp(-d2 * 18.0);
  float glow = exp(-d2 * 4.5);
  vec3 col = vColor * glow * 1.6 + vec3(1.0, 0.96, 0.9) * core * 1.8;
  gl_FragColor = vec4(col, (glow * 0.7 + core) * vAlpha);
}
`;

const matteVertex = /* glsl */ `
uniform float uTime, uPointScale, uIntensity;
attribute vec4 aA; // t0, life, tau, g
attribute vec4 aB; // p0, size
attribute vec4 aC; // v0, seed
attribute vec4 aD; // colour, opacity
attribute vec4 aE; // kind, growth, fade-in
varying vec3 vColor;
varying float vAlpha;
varying float vKind;
varying float vSpin;
${MOTION}
void main() {
  float age = uTime - aA.x;
  float f = age / aA.y;
  float kind = aE.x;
  float seed = aC.w;
  vec3 pos = motion(aB.xyz, aC.xyz, aA.z, aA.w, max(age, 0.0));
  if (kind == 1.0 || kind == 3.0) {
    // Paper and snow flutter as they fall.
    pos.x += sin(age * (3.0 + seed * 3.0) + seed * 40.0) * (kind == 1.0 ? 0.35 : 0.2);
    pos.z += cos(age * (2.5 + seed * 2.0) + seed * 25.0) * (kind == 1.0 ? 0.35 : 0.2);
  }
  float alive = (age >= 0.0 && f <= 1.0 && pos.y > -0.05) ? 1.0 : 0.0;
  float alpha = aD.w * smoothstep(0.0, max(aE.z, 0.001), age) * (1.0 - smoothstep(0.55, 1.0, f)) * alive;
  float size = aB.w * mix(1.0, aE.y, sqrt(clamp(f, 0.0, 1.0)));
  vKind = kind;
  vSpin = age * (4.0 + seed * 8.0) + seed * 30.0;
  vColor = aD.rgb;
  vAlpha = alpha * (kind == 0.0 ? 1.0 : uIntensity);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = alive > 0.0 ? clamp(size * uPointScale / max(-mv.z, 0.1), 1.0, 512.0) : 0.0;
}
`;

const matteFragment = /* glsl */ `
uniform float uAmbient, uSmokeOpacity;
uniform vec3 uFlashLight;
varying vec3 vColor;
varying float vAlpha;
varying float vKind;
varying float vSpin;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  if (r > 1.0 || vAlpha <= 0.0) discard;
  if (vKind == 1.0) {
    // Confetti: a spinning paper square, bright on one face.
    float s = sin(vSpin), k = cos(vSpin);
    vec2 q = vec2(k * c.x - s * c.y, s * c.x + k * c.y);
    if (abs(q.x) > 0.32 || abs(q.y) > 0.2) discard;
    float shade = 0.45 + 0.55 * abs(sin(vSpin * 0.7));
    gl_FragColor = vec4(vColor * shade * max(uAmbient, 0.55), vAlpha);
    return;
  }
  if (vKind == 2.0) {
    // Bubble: a thin bright rim and a highlight.
    float rim = smoothstep(0.72, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r));
    float hi = exp(-dot(c - vec2(-0.18, 0.18), c - vec2(-0.18, 0.18)) * 120.0);
    gl_FragColor = vec4(mix(vColor, vec3(1.0), hi) * max(uAmbient, 0.5), (rim * 0.7 + hi) * vAlpha);
    return;
  }
  // Smoke and snow: soft round puffs.
  float a = exp(-r * r * (vKind == 3.0 ? 4.0 : 2.2));
  // Smoke catches the light of the bursts for an instant, then falls back to shadow.
  float smokeOpacity = vKind == 0.0 ? uSmokeOpacity : 1.0;
  gl_FragColor = vec4(vColor * uAmbient + uFlashLight * (0.6 + 0.4 * (1.0 - r)), a * vAlpha * smokeOpacity);
}
`;

function blendMaterial(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, additive: boolean) {
  // Colour is added (light) or blended (smoke, paper), and the target's alpha
  // is left alone so overlapping particles never invert the composited canvas.
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms,
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

function instancedPoints(data: Float32Array, stride: number, names: string[], baseVertices: number): THREE.InstancedBufferGeometry | null {
  const n = data.length / stride;
  if (n < 1) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(baseVertices * 3), 3));
  const k = new Float32Array(baseVertices);
  for (let i = 0; i < baseVertices; i++) k[i] = i;
  g.setAttribute('aK', new THREE.BufferAttribute(k, 1));
  const buf = new THREE.InstancedInterleavedBuffer(data, stride, 1);
  names.forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}

const GLOW_ATTRS = ['aA', 'aB', 'aC', 'aD', 'aE', 'aF'];
const MATTE_ATTRS = ['aA', 'aB', 'aC', 'aD', 'aE'];

export interface PyroEffectProps {
  batch: PyroBatch;
  /** Seconds since the cue started. */
  elapsed: number;
  position: [number, number, number];
  wind: Wind2;
  brightness?: number;
  /** Spark samples per tail (fewer on phones). */
  samples?: number;
  /** How much the scene lights smoke and paper (night ≈ 0.35). */
  ambient?: number;
  /** Display-only smoke alpha multiplier; other matte particles are unchanged. */
  smokeOpacity?: number;
  /** World height of the water surface, when the scene has water: draws reflections. */
  waterY?: number | null;
}

const _flashColor = new THREE.Color();
const _warmWhite = new THREE.Color(1, 0.95, 0.85);

export default function PyroEffect({ batch, elapsed, position, wind, brightness = 1, samples = 16, ambient = 0.4, smokeOpacity = 1, waterY = null }: PyroEffectProps) {
  const { camera, gl } = useThree();

  const geoms = useMemo(() => ({
    heads: instancedPoints(batch.heads, GLOW_STRIDE, GLOW_ATTRS, 1),
    tailed: instancedPoints(batch.tailed, GLOW_STRIDE, GLOW_ATTRS, samples + 1),
    matte: instancedPoints(batch.matte, MATTE_STRIDE, MATTE_ATTRS, 1),
  }), [batch, samples]);
  useEffect(() => () => { geoms.heads?.dispose(); geoms.tailed?.dispose(); geoms.matte?.dispose(); }, [geoms]);

  const mats = useMemo(() => {
    const common = () => ({
      uTime: { value: 0 }, uPointScale: { value: 800 }, uIntensity: { value: 1 },
      uWind: { value: new THREE.Vector2() }, uSamples: { value: samples }, uAmbient: { value: ambient }, uSmokeOpacity: { value: 1 },
      uMirror: { value: 0 }, uWaterY: { value: 0 }, uFlashLight: { value: new THREE.Color(0, 0, 0) },
    });
    const mirror = blendMaterial(glowVertex, glowFragment, common(), true);
    mirror.uniforms.uMirror.value = 1;
    return {
      glow: blendMaterial(glowVertex, glowFragment, common(), true),
      mirror,
      matte: blendMaterial(matteVertex, matteFragment, common(), false),
    };
    // Uniforms are refreshed every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => { mats.glow.dispose(); mats.mirror.dispose(); mats.matte.dispose(); }, [mats]);

  useFrame(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const fov = persp.isPerspectiveCamera ? persp.fov : 50;
    const pointScale = gl.domElement.height / (2 * Math.tan((fov * Math.PI) / 360));
    // Light of the bursts on this cue's smoke: a quick flash that decays.
    const light = mats.matte.uniforms.uFlashLight.value as THREE.Color;
    light.setRGB(0, 0, 0);
    for (const fl of batch.flashes) {
      const dt = elapsed - fl.t;
      if (dt < 0 || dt > 2) continue;
      const k = Math.min(1.5, fl.power) * Math.exp(-dt / 0.3) * 0.9 * brightness;
      _flashColor.set(fl.color).lerp(_warmWhite, 0.5);
      light.r += _flashColor.r * k; light.g += _flashColor.g * k; light.b += _flashColor.b * k;
    }
    for (const m of [mats.glow, mats.mirror, mats.matte]) {
      const u = m.uniforms;
      u.uWaterY.value = (waterY ?? 0) - position[1];
      u.uTime.value = elapsed;
      u.uPointScale.value = pointScale;
      u.uIntensity.value = brightness;
      (u.uWind.value as THREE.Vector2).set(wind.x, wind.z);
      u.uSamples.value = samples;
      u.uAmbient.value = ambient;
      u.uSmokeOpacity.value = Number.isFinite(smokeOpacity) ? Math.max(0, Math.min(1, smokeOpacity)) : 1;
    }
  });

  return (
    <group position={position}>
      {geoms.matte && <points geometry={geoms.matte} material={mats.matte} frustumCulled={false} renderOrder={105} />}
      {geoms.tailed && <points geometry={geoms.tailed} material={mats.glow} frustumCulled={false} renderOrder={110} />}
      {geoms.heads && <points geometry={geoms.heads} material={mats.glow} frustumCulled={false} renderOrder={111} />}
      {waterY != null && geoms.tailed && <points geometry={geoms.tailed} material={mats.mirror} frustumCulled={false} renderOrder={103} />}
      {waterY != null && geoms.heads && <points geometry={geoms.heads} material={mats.mirror} frustumCulled={false} renderOrder={103} />}
    </group>
  );
}
