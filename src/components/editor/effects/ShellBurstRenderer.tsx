import { useRef, useMemo, useEffect, useState } from 'react';
import { getRenderQuality, scaleParticleCount } from '@/render/finish/renderQuality';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { hash01 } from '@/lib/pyroNoise';
import { fastCos, fastSin } from '@/lib/trigLut';
import type { BurstVisualCalibration } from '@/lib/burstLabCalibration';

import { profileForPattern, relativeDragFactor, relativeTrailDragFactor } from '@/lib/starBallistics';
import { isEnabled } from '@/lib/featureFlags';
import { emberTail } from '@/render/behavior/emberTail';
import {
  createShellBurst,
  stepParticle,
  getBreakSpeed,
  getStarCount,
  getStarLifetime,
  getStarSpread,
  getParticleSize,
  getMaterialType,
  getBurstSmokeDensity,
  GRAVITY,
  type BurstPattern,
  type ParticleState,
  type StepModifiers,
  getFormulationModifiers,
} from '@/lib/pyroPhysics';
import { windField } from '@/core/engine/windField';
import { useSceneStore } from '@/store/useSceneStore';
import { getThreeBlending, getMaxEnergy, GROUND_LIGHT_SCALE } from '@/lib/niagaraBlenderRules';
import { getRealFormulation, formulationToCompound } from '@/render_ultra/fireworks/particleChemistry';
import { readDensityAt, type FluidGrid } from '@/render_ultra/fireworks/niagaraFluids';
import {
  GLSL_BLACKBODY,
  GLSL_STAR_COOLING,
  GLSL_MOTION_STRETCH,
  starRadiance,
} from '@/render/shaders/starRealism';
import { burstStarLook, GLSL_STREAK, GLSL_HG_PHASE } from '@/render/shaders/burstStarLook';

// ── Pre-allocated singletons (Zero-GC) ──────────────────────────────
const _warmSmokeColor = new THREE.Color(0.47, 0.40, 0.33);
const _coolSmokeColor = new THREE.Color(0.40, 0.47, 0.53);
const _windOut: [number, number, number] = [0, 0, 0];
/** Atributos do pistil atualizados por frame — array hoisted (evita alocar + closure/frame). */
const PISTIL_ATTRS = ['position', 'aLife', 'aMaxLife', 'aBrightness', 'aVelocity'] as const;
/** getMaxEnergy(0) é constante — resolvido uma vez, não 2x por frame por burst. */
const MAX_ENERGY_0 = getMaxEnergy(0);
/** Teto do pool de faíscas de glitter (por burst). */
const GLITTER_MAX = 800;

/** Escreve uma faísca de glitter em um objeto do pool (zero alocação). */
function writeGlitterParticle(out: ParticleState, parent: ParticleState): void {
  out.x = parent.x + (Math.random() - 0.5) * 0.1;
  out.y = parent.y + (Math.random() - 0.5) * 0.1;
  out.z = parent.z + (Math.random() - 0.5) * 0.1;
  out.vx = parent.vx * 0.1 + (Math.random() - 0.5) * 0.5;
  out.vy = parent.vy * 0.1 - 0.5;
  out.vz = parent.vz * 0.1 + (Math.random() - 0.5) * 0.5;
  out.life = 0;
  out.maxLife = 0.2 + Math.random() * 0.15;
  out.brightness = 0.6 + Math.random() * 0.4;
}

/** Copia o estado de uma partícula para outra (swap-and-pop sem trocar refs do pool). */
function copyParticle(dst: ParticleState, src: ParticleState): void {
  dst.x = src.x; dst.y = src.y; dst.z = src.z;
  dst.vx = src.vx; dst.vy = src.vy; dst.vz = src.vz;
  dst.life = src.life; dst.maxLife = src.maxLife;
  dst.brightness = src.brightness;
}

interface SmokePuff {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; maxAge: number; scale: number; seed: number;
  /** Constantes de turbulência resolvidas no spawn (LUT por partícula). */
  turbFreqX: number; turbFreqZ: number; turbAmp: number;
  phaseX: number; phaseZ: number;
  active: boolean;
}


// ── Custom GPU Shaders (Skybrush-grade thermal rendering) ───────────

const BURST_VERTEX = `
  attribute float aLife;
  attribute float aMaxLife;
  attribute float aBrightness;
  attribute vec3 aVelocity;
  
  
  varying float vLife;
  varying float vMaxLife;
  varying float vBrightness;
  varying float vSpeed;
  varying vec2 vScreenDir;
  varying float vStretch;
  
  uniform float uTime;
  uniform float uBaseSize;
  uniform float uHDRMultiplier;
  uniform float uCaliberScale;
  uniform float uRealism;
  uniform float uStretchGain;
  
  void main() {
    vLife = aLife;
    vMaxLife = aMaxLife;
    vBrightness = aBrightness;
    vSpeed = length(aVelocity);
    
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

    // Direcao da velocidade projetada em tela: base da silhueta correta.
    vec4 pHead = projectionMatrix * (modelViewMatrix * vec4(position + aVelocity, 1.0));
    vec4 pTail = projectionMatrix * mvPosition;
    vec2 sHead = pHead.xy / max(abs(pHead.w), 1e-4);
    vec2 sTail = pTail.xy / max(abs(pTail.w), 1e-4);
    vec2 dirScreen = sHead - sTail;
    vec2 dirNorm = length(dirScreen) > 1e-5 ? normalize(dirScreen) : vec2(0.0, 1.0);
    vScreenDir = mix(vec2(0.0, 1.0), dirNorm, uRealism);
    
    // Size: larger at birth, shrinking as star burns out
    float rawRatio = clamp(aLife / aMaxLife, 0.0, 1.0);
    
    // Detonation envelope: burst expands progressively in first 1% of life
    // (fast enough to look like a real shell break, not slow-motion)
    float detonationPhase = smoothstep(0.0, 0.01, rawRatio);
    float burstEnvelope = mix(0.55, 1.0, detonationPhase);
    
    float sizeDecay = mix(1.0, 0.15, pow(rawRatio, 0.8));
    // Slight bloom pulse at birth, modulated by detonation
    float birthPulse = rawRatio < 0.05 ? 1.0 + (1.0 - rawRatio / 0.05) * 0.8 * burstEnvelope : 1.0;

    
    // Estiramento por velocidade: o sprite cresce no eixo longo para caber o
    // traco; o fragment afina o eixo transversal (traco fino, nao bola maior).
    float streak = clamp(vSpeed * 0.05 * uStretchGain, 0.0, 4.0);
    vStretch = 1.0 + streak * uRealism;
    float streakGrow = 1.0 + streak * 0.55 * uRealism;
    gl_PointSize = uBaseSize * sizeDecay * birthPulse * burstEnvelope * streakGrow * (300.0 / -mvPosition.z);
    gl_PointSize = clamp(gl_PointSize, 1.0, (64.0 + uCaliberScale * 8.0) * (1.0 + uRealism));
    
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BURST_FRAGMENT = `
  varying float vLife;
  varying float vMaxLife;
  varying float vBrightness;
  varying float vSpeed;
  varying vec2 vScreenDir;
  varying float vStretch;
  
  uniform float uRealism;
  uniform vec3 uColor;
  uniform vec3 uColor2;
  uniform float uColorChangePoint;
  uniform float uHDRMultiplier;
  uniform float uTime;
  uniform float uThermalSpeed;
  uniform float uMaxEnergy;
  uniform float uCoreHdr;
  uniform float uHeadBias;

  ${GLSL_BLACKBODY}
  ${GLSL_STAR_COOLING}
  ${GLSL_MOTION_STRETCH}
  ${GLSL_STREAK}

  void main() {
    // Velocity-based sprite elongation (Niagara Sprite Alignment -> Velocity)
    float speedFactor = clamp(vSpeed * 0.05, 0.0, 3.0);
    vec2 legacyCoord = gl_PointCoord;
    legacyCoord.y = (legacyCoord.y - 0.5) / (1.0 + speedFactor) + 0.5;
    float legacyDist = length(legacyCoord - vec2(0.5));

    // Realismo: traco fino ao longo da velocidade em tela. gl_PointCoord tem
    // y para baixo; a direcao de tela tem y para cima -> inverte y.
    vec2 pc = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
    vec2 s = fxkStreak(pc, vScreenDir, vStretch);
    // Cabeca (frente) compacta, cauda (tras) longa e esmaecendo.
    float front = step(0.0, s.x);
    vec2 sh = vec2(s.x * mix(1.0, vStretch * (1.0 + uHeadBias), front), s.y);
    float realDist = length(sh);
    float tailFade = mix(1.0, clamp(1.0 + s.x * 2.0, 0.0, 1.0), uHeadBias * (1.0 - front));

    float dist = mix(legacyDist, realDist, uRealism);
    if (dist > 0.5) discard;
    vec2 stretchedCoord = mix(legacyCoord, s + vec2(0.5), uRealism);
    
    float rawRatio = clamp(vLife / vMaxLife, 0.0, 1.0);
    float lifeRatio = clamp(rawRatio * uThermalSpeed, 0.0, 1.0);
    
    // Color-change
    vec3 baseHue = mix(uColor, uColor2, smoothstep(uColorChangePoint - 0.1, uColorChangePoint + 0.1, rawRatio));
    
    // Thermal color transition: white-hot -> saturated -> ember -> charcoal
    vec3 whiteHot = mix(vec3(1.0, 0.95, 0.8), baseHue * 1.2 + vec3(0.08), 0.5) * (0.1 + uHDRMultiplier * 0.02);
    vec3 saturated = baseHue * 0.8;
    vec3 ember = vec3(baseHue.r * 0.5 + 0.25, baseHue.g * 0.15 + 0.05, baseHue.b * 0.05);
    vec3 charcoal = vec3(0.12, 0.06, 0.02);
    
    // Corpo negro: T(t) por resfriamento de Newton; cor quimica preservada.
    float bbTemp = fxkStarTemp(lifeRatio, 2600.0, 900.0, 2.35);
    vec3 bbRgb = fxkBlackbody(bbTemp);
    float bbRad = fxkStarRadiance(lifeRatio, 2600.0, 900.0, 2.35);
    vec3 physicalColor = mix(baseHue, baseHue * bbRgb * 1.35 + bbRgb * 0.18, 0.62) * (0.35 + bbRad * 0.9);

    vec3 thermalColor;
    if (lifeRatio < 0.04) {
      thermalColor = mix(whiteHot, saturated, lifeRatio / 0.04);
    } else if (lifeRatio < 0.55) {
      thermalColor = mix(saturated, baseHue * 1.0, (lifeRatio - 0.04) / 0.51);
    } else if (lifeRatio < 0.80) {
      thermalColor = mix(baseHue, ember, (lifeRatio - 0.55) / 0.25);
    } else {
      thermalColor = mix(ember, charcoal, (lifeRatio - 0.80) / 0.20);
    }
    
    thermalColor = mix(thermalColor, physicalColor, uRealism);

    // Soft particle edge -- Gaussian with speed-dependent tightness
    float coreRadius = mix(28.0, 15.0, clamp(speedFactor * 0.3, 0.0, 1.0));
    float coreGlow = exp(-dist * dist * coreRadius);
    float outerGlow = exp(-dist * dist * 10.0);
    float glow = (coreGlow * 0.6 + outerGlow * 0.4) * mix(1.0, tailFade, uRealism);
    
    // Stochastic flicker -- hash-based, non-periodic combustion irregularity
    float flickerHash = fract(sin(dot(vec2(vLife * 31.7 + stretchedCoord.x * 5.3, vBrightness * 17.3 + vSpeed * 0.7), vec2(127.1, 311.7))) * 43758.5453);
    float flickerHash2 = fract(sin(dot(vec2(vLife * 53.1, stretchedCoord.y * 29.7), vec2(269.5, 183.3))) * 43758.5453);
    float flicker = 0.78 + 0.22 * (flickerHash * 0.6 + flickerHash2 * 0.4);
    
    // Opacity fade
    float fadeIn = smoothstep(0.0, 0.03, rawRatio);
    float fadeOut = 1.0 - pow(rawRatio, 1.8);
    // Radiancia ^4 substitui o fade linear: flash forte, apagar rapido.
    float fadeOutPhysical = clamp(fxkStarRadiance(rawRatio, 2600.0, 900.0, 2.35), 0.0, 1.0);
    float fade = mix(fadeOut, fadeOut * (0.35 + 0.65 * fadeOutPhysical), uRealism);
    float alpha = fadeIn * fade * vBrightness * glow * flicker;

    vec3 finalColor = min(thermalColor * glow, vec3(uMaxEnergy));

    // Nucleo HDR: ponto incandescente quase branco na cabeca, acima do teto
    // do corpo para o bloom pegar; some junto com a radiancia da estrela.
    float hotCore = exp(-realDist * realDist * 110.0) * bbRad * uCoreHdr * front * uRealism;
    vec3 coreColor = mix(vec3(1.0, 0.95, 0.84), baseHue + vec3(0.35), 0.25);
    finalColor += min(coreColor * hotCore * (0.9 + uHDRMultiplier * 0.04), vec3(uMaxEnergy * 1.6));
    alpha = max(alpha, hotCore * fadeIn * vBrightness * 0.9);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

// ── Afterglow shader (persistent glow cloud after burst) ────────────

const AFTERGLOW_FRAGMENT = `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uAfterglowIntensity;
  
  void main() {
    float dist = length(vUv - vec2(0.5)) * 2.0;
    if (dist > 1.0) discard;
    // Nuvem suave sem borda (sprite voltado a camera, nao esfera solida).
    float glow = exp(-dist * dist * 3.5) * (1.0 - dist);
    vec3 warmShift = uColor + vec3(0.1, -0.05, -0.1) * sin(uTime * 0.5);
    float k = uOpacity * uAfterglowIntensity;
    gl_FragColor = vec4(warmShift * glow * k * 3.0, k * glow * 0.5);
  }
`;

// ── Volumetric Smoke Billboard Shader (Niagara SubUV style) ─────────

const SMOKE_VERTEX = `
  uniform float aAge;
  uniform float aMaxAge;
  uniform float aScale;
  uniform float aSeed;
  
  varying float vAge;
  varying float vMaxAge;
  varying float vSeed;
  varying vec2 vUv;
  varying vec2 vLightDir;
  varying float vCosTheta;
  varying float vLightNear;
  uniform vec3 uBurstWorld;
  
  void main() {
    vAge = aAge;
    vMaxAge = aMaxAge;
    vSeed = aSeed;
    vUv = uv;
    
    // Billboard: always face camera
    vec3 cameraRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cameraUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    
    float lifeRatio = clamp(aAge / aMaxAge, 0.0, 1.0);
    float expansion = aScale * (0.5 + lifeRatio * 3.0);
    
    vec3 vertexPosition = position.x * cameraRight * expansion + position.y * cameraUp * expansion;

    // Retroiluminacao: direcao do puff ate o burst projetada no plano do
    // billboard (lado que encara a luz) + angulo de espalhamento visto pela camera.
    vec3 puffWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 toBurst = uBurstWorld - puffWorld;
    float dBurst = max(length(toBurst), 1e-3);
    vec2 d2 = vec2(dot(toBurst, cameraRight), dot(toBurst, cameraUp));
    vLightDir = length(d2) > 1e-4 ? normalize(d2) : vec2(0.0, 1.0);
    vec3 toCam = normalize(cameraPosition - puffWorld);
    // cos entre a luz que atravessa o puff (burst->puff) e a direcao ate a camera.
    vCosTheta = dot(-toBurst / dBurst, toCam);
    float puffRadius = max(length((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), 1e-3);
    vLightNear = 1.0 / (1.0 + (dBurst / (puffRadius * 3.0)) * (dBurst / (puffRadius * 3.0)));
    vec4 mvPosition = modelViewMatrix * vec4(vertexPosition, 1.0);
    
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SMOKE_FRAGMENT = `
  varying float vAge;
  varying float vMaxAge;
  varying float vSeed;
  varying vec2 vUv;
  
  uniform vec3 uSmokeColor;
  uniform float uSmokeOpacity;
  uniform float uTime;
  uniform vec3 uBurstLight;
  uniform float uBurstLightEnergy;
  uniform float uBacklight;
  varying vec2 vLightDir;
  varying float vCosTheta;
  varying float vLightNear;

  ${GLSL_HG_PHASE}
  
  // Procedural turbulence noise (GPU-friendly)
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    vec2 shift = vec2(100.0);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.0 + shift;
      a *= 0.5;
    }
    return v;
  }
  
  void main() {
    float lifeRatio = clamp(vAge / vMaxAge, 0.0, 1.0);
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    
    // Soft circular mask with turbulent edge
    float turbulence = fbm(centered * 3.0 + vec2(vSeed * 10.0, uTime * 0.3));
    float edgeSoftness = 0.9 + turbulence * 0.3;
    float mask = smoothstep(edgeSoftness, edgeSoftness - 0.4, dist);
    
    // Internal wisps
    float wisps = fbm(centered * 5.0 + vec2(uTime * 0.15, vSeed * 20.0));
    mask *= 0.6 + wisps * 0.4;
    
    // Fade in/out over lifetime
    float fadeIn = smoothstep(0.0, 0.15, lifeRatio);
    float fadeOut = 1.0 - smoothstep(0.5, 1.0, lifeRatio);
    float alpha = mask * fadeIn * fadeOut * uSmokeOpacity;
    
    // Warm gray tinted by burst color, darkening over time
    vec3 col = mix(uSmokeColor * 0.4 + vec3(0.15), vec3(0.08, 0.06, 0.05), lifeRatio * 0.7);

    // Espalhamento: a fumaca e ILUMINADA pelo burst enquanto ele queima.
    // uBurstLightEnergy segue a mesma curva de radiancia das estrelas, entao
    // o brilho da nuvem cai junto com o efeito (sincronizado com o relogio do show).
    float baseScatter = uBurstLightEnergy * (0.55 + 0.45 * wisps) * (1.0 - lifeRatio * 0.6);
    // Espalhamento frontal (Henyey-Greenstein g=0.55): fumaca entre a camera
    // e o burst brilha forte; borda voltada para o burst ganha contorno claro.
    float phase = fxkHgPhase(vCosTheta, 0.55);
    float facing = clamp(dot(centered, vLightDir) * 0.5 + 0.5, 0.0, 1.0);
    float thin = 1.0 - clamp(mask * 1.6, 0.0, 1.0);
    float rim = facing * facing * (0.35 + 0.65 * thin);
    float inscatter = baseScatter * mix(1.0, (0.35 + 0.4 * phase + 1.1 * rim) * (0.4 + 0.6 * vLightNear), clamp(uBacklight, 0.0, 1.0)) * max(uBacklight, 0.0);
    // Luz quente: o centro do burst e mais branco que a cor quimica.
    vec3 lightCol = mix(uBurstLight, vec3(1.0, 0.9, 0.75), 0.3);
    col += lightCol * inscatter;
    alpha *= 1.0 + inscatter * 0.35;

    gl_FragColor = vec4(col, alpha);
  }
`;

// ── Opening flash sprite (camera-facing, soft HDR core) ─────────────
// Substitui a esfera solida: um clarao curto de abertura, separado das
// estrelas, que some antes delas se espalharem. Dirigido por progress.

const FLASH_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 cameraRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cameraUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float scale = length((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    vec3 world = center + (position.x * cameraRight + position.y * cameraUp) * scale;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const FLASH_FRAGMENT = `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uIntensity;
  void main() {
    float d = length(vUv - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 40.0);
    float halo = exp(-d * d * 5.0) * (1.0 - d);
    vec3 col = vec3(1.0, 0.96, 0.88) * core * 2.2 + mix(uColor, vec3(1.0, 0.9, 0.75), 0.4) * halo;
    gl_FragColor = vec4(col * uIntensity, (core + halo * 0.6) * uIntensity);
  }
`;

// ── Constants ───────────────────────────────────────────────────────

const MAX_PARTICLES = 2000;

export interface ShellBurstRendererProps {
  position: [number, number, number];
  color: string;
  progress: number;
  caliber?: number;
  pattern?: BurstPattern;
  secondaryColor?: string;
  hasPistil?: boolean;
  pistilColor?: string;
  colorTransition?: 'none' | 'to' | 'changing' | 'alternating';
  trailType?: 'none' | 'comet' | 'glitter' | 'brocade' | 'charcoal' | 'smoke';
  fallingLeaves?: boolean;
  formulationId?: string;
  /** VDL angle offset in degrees — rotates entire burst */
  angleOffset?: number;
  /** VDL noTrail flag — suppresses trails even for types that force them */
  noTrail?: boolean;
  /** Instance-local calibration for visual benches. Never mutates scene settings. */
  visualCalibration?: Readonly<BurstVisualCalibration>;
  /** Stable seed for deterministic side-by-side comparison. */
  deterministicSeed?: number;
  /** Freezes particle integration while retaining the rendered frame. */
  simulationPaused?: boolean;
  simulationTime?: number;
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0 || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/**
 * GPU-accelerated shell burst renderer with real-time store controls.
 * 
 * Connected Skybrush/Scene store parameters:
 * - hdrMultiplier: Controls peak brightness of white-hot core (1-8x)
 * - starDrag: Aerodynamic drag coefficient on star particles
 * - windSpeed/windDirection: Environmental wind from Flockwave protocol
 * - afterglowDuration/afterglowIntensity: Post-burst glow cloud
 * - burstFlashIntensity: Detonation flash sphere brightness
 * - thermalTransitionSpeed: Rate of thermal color cooling
 */
export default function ShellBurstRenderer({
  position,
  color,
  progress,
  caliber = 4,
  pattern = 'peony',
  secondaryColor,
  hasPistil = false,
  pistilColor = '#FFFFFF',
  colorTransition = 'none',
  trailType = 'none',
  fallingLeaves = false,
  formulationId,
  angleOffset = 0,
  noTrail = false,
  visualCalibration,
  deterministicSeed,
  simulationPaused = false,
  simulationTime,
}: ShellBurstRendererProps) {
  const [, setRenderTick] = useState(0);

  // Flags e perfil fisico resolvidos uma vez (usados ja na semeadura das particulas).
  const realismOn = useMemo(() => isEnabled('r_star_realism_v3'), []);
  const starLook = useMemo(() => burstStarLook(pattern), [pattern]);
  const groupRef = useRef<THREE.Group>(null);
  const crossetteModsRef = useRef<StepModifiers>({});
  const ballisticsOn = useMemo(() => isEnabled('r_star_ballistics_v1'), []);
  const emberTailOn = useMemo(() => isEnabled('r_hdr_ember_tail'), []);
  const starProfile = useMemo(() => profileForPattern(pattern), [pattern]);
  const trailDragFactor = useMemo(() => relativeTrailDragFactor(pattern), [pattern]);
  const pointsRef = useRef<THREE.Points>(null);
  const pistilPointsRef = useRef<THREE.Points>(null);
  const glitterRef = useRef<THREE.Points>(null);
  const afterglowRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<ParticleState[] | null>(null);
  const pistilParticlesRef = useRef<ParticleState[] | null>(null);
  // Pool fixo de faíscas de glitter (zero alocação em runtime).
  const glitterPool = useMemo<ParticleState[]>(
    () => Array.from({ length: GLITTER_MAX }, () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, brightness: 0,
    })),
    [],
  );
  const glitterCount = useRef(0);
  const initTimeRef = useRef<number>(0);

  // ── Smoke billboard system ──
  const SMOKE_COUNT = Math.max(6, Math.round(16 * getRenderQuality().smokeMultiplier));
  const smokeMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const smokeSpawned = useRef(false);
  // Pool de puffs pré-alocado: o spawn muta em vez de criar 16 objetos por burst.
  const smokeParticles = useMemo<SmokePuff[]>(
    () => Array.from({ length: SMOKE_COUNT }, () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      age: 0, maxAge: 1, scale: 1, seed: 0,
      turbFreqX: 0.3, turbFreqZ: 0.25, turbAmp: 0.02,
      phaseX: 0, phaseZ: 0,
      active: false,
    })),
    [],
  );


  // ── Read real-time store values (Skybrush environment + pyro controls) ──
  const sceneSettings = useSceneStore(st => st.settings);
  const {
    hdrMultiplier,
    starDrag,
    windSpeed,
    windDirection,
    afterglowDuration,
    afterglowIntensity,
    burstFlashIntensity,
    thermalTransitionSpeed,
  } = sceneSettings;
  const calibratedHdr = hdrMultiplier * (visualCalibration?.hdrMultiplier ?? 1);
  const calibratedFlash = burstFlashIntensity * (visualCalibration?.flashMultiplier ?? 1);
  const calibratedAfterglow = afterglowIntensity * (visualCalibration?.afterglowMultiplier ?? 1);

  // Compute wind vector from speed + direction (Skybrush Flockwave convention: 0°=North, CW)
  const windVec = useMemo<[number, number, number]>(() => {
    const dirRad = (windDirection * Math.PI) / 180;
    return [
      Math.sin(dirRad) * windSpeed,
      0,
      -Math.cos(dirRad) * windSpeed,
    ];
  }, [windSpeed, windDirection]);

  // ── Real formulation override ──
  const realFormulation = useMemo(() => formulationId ? getRealFormulation(formulationId) : undefined, [formulationId]);
  const realCompound = useMemo(() => realFormulation ? formulationToCompound(realFormulation) : undefined, [realFormulation]);
  const formMods = useMemo(() => formulationId ? getFormulationModifiers(formulationId) : null, [formulationId]);

  // Use formulation color if available, otherwise prop color
  const baseColor = useMemo(() => {
    if (realCompound) return realCompound.color.clone();
    return new THREE.Color(color);
  }, [color, realCompound]);

  const starCount = useMemo(() => {
    const base = getStarCount(caliber);
    // Shape polish v1: +20% star density for fuller silhouette (conservative).
    const polished = isEnabled('r_shape_polish_v1') ? Math.round(base * 1.2) : base;
    return Math.min(MAX_PARTICLES, scaleParticleCount(polished, 24));
  }, [caliber]);
  const breakSpeed = useMemo(() => {
    const base = getBreakSpeed(caliber);
    return formMods ? base * formMods.velocityScale : base;
  }, [caliber, formMods]);
  const starLifetime = useMemo(() => {
    const base = getStarLifetime(caliber);
    const formulated = formMods ? base * formMods.burnRateScale : base;
    return formulated * (visualCalibration?.lifetimeMultiplier ?? 1);
  }, [caliber, formMods, visualCalibration?.lifetimeMultiplier]);
  const burstSpread = useMemo(() => getStarSpread(caliber), [caliber]);
  const baseSize = useMemo(() => {
    const base = getParticleSize(caliber);
    const formulated = formMods ? base * formMods.sparkSizeScale : base;
    return formulated * (visualCalibration?.particleSizeMultiplier ?? 1);
  }, [caliber, formMods, visualCalibration?.particleSizeMultiplier]);

  const pistilCount = useMemo(() => hasPistil ? Math.round(starCount * 0.25) : 0, [hasPistil, starCount]);
  const pistilColorObj = useMemo(() => new THREE.Color(pistilColor), [pistilColor]);
  const secondaryColorObj = useMemo(() => new THREE.Color(secondaryColor || color), [secondaryColor, color]);
  // Instance-local stepMods to prevent shared mutation across concurrent bursts
  const stepModsRef = useRef<StepModifiers>(fallingLeaves ? { fallingLeaves: true, reducedGravity: 0.3 } : {});
  useEffect(() => {
    stepModsRef.current = fallingLeaves ? { fallingLeaves: true, reducedGravity: 0.3 } : {};
  }, [fallingLeaves]);

  // Initialize particles + per-particle drag coefficients on first render
  const particleDragCoeffs = useRef<Float32Array>(new Float32Array(MAX_PARTICLES));
  useEffect(() => {
    const rand = deterministicSeed === undefined ? Math.random : createSeededRandom(deterministicSeed);
    const mainParticles = createShellBurst(starCount, breakSpeed, pattern, starLifetime, rand);
    if (fallingLeaves) mainParticles.forEach((p, i) => { p.seed = i / starCount; });
    particlesRef.current = mainParticles;

    // Arrasto por particula.
    // Balistica v1: k = 0.5*rho*Cd*A/m derivado do perfil fisico do padrao,
    // normalizado pelo peony para que o slider de drag da cena continue valendo.
    // Legado: proxy por sparkSize (mantido literal quando a flag esta OFF).
    const dragCoeffs = particleDragCoeffs.current;
    if (ballisticsOn) {
      const patternFactor = relativeDragFactor(pattern);
      // Estrela real nao sai toda igual do cartucho: +/-15% de diametro vira
      // dispersao de arrasto, que e o que quebra a "casca de bolha" perfeita.
      for (let i = 0; i < starCount; i++) {
        const sizeVariance = 0.85 + rand() * 0.30;
        dragCoeffs[i] = patternFactor / sizeVariance;
      }
    } else {
      const baseSparkSize = realFormulation ? realFormulation.sparkSize : 1.0;
      const tempFactor = realFormulation ? Math.min(1.0, realFormulation.temperature / 2500) : 0.5;
      for (let i = 0; i < starCount; i++) {
        const densityVariance = 0.7 + rand() * 0.6;
        const effectiveMass = baseSparkSize * densityVariance * (0.8 + tempFactor * 0.4);
        dragCoeffs[i] = 1.0 / (0.5 + effectiveMass * 0.3);
      }
    }

    if (hasPistil) {
      const pistilPs = createShellBurst(pistilCount, breakSpeed * 0.4, 'peony', starLifetime * 0.8, rand);
      pistilPs.forEach((p, i) => { p.seed = i / pistilCount; });
      pistilParticlesRef.current = pistilPs;
    }
    glitterCount.current = 0;
    glitterWriteIdx.current = 0;
    initTimeRef.current = 0;
  }, [starCount, breakSpeed, pattern, starLifetime, hasPistil, pistilCount, fallingLeaves, ballisticsOn, realFormulation, deterministicSeed]);

  // Buffer attributes (reused — no GC pressure)
  const { posBuffer, lifeBuffer, maxLifeBuffer, brightnessBuffer, velocityBuffer } = useMemo(() => ({
    posBuffer: new Float32Array(MAX_PARTICLES * 3),
    lifeBuffer: new Float32Array(MAX_PARTICLES),
    maxLifeBuffer: new Float32Array(MAX_PARTICLES),
    brightnessBuffer: new Float32Array(MAX_PARTICLES),
    velocityBuffer: new Float32Array(MAX_PARTICLES * 3),
  }), []);

  // Pistil buffers
  const pistilSize = Math.max(pistilCount, 1);
  const pistilBuffers = useMemo(() => ({
    pos: new Float32Array(pistilSize * 3),
    life: new Float32Array(pistilSize),
    maxLife: new Float32Array(pistilSize),
    brightness: new Float32Array(pistilSize),
    velocity: new Float32Array(pistilSize * 3),
  }), [pistilSize]);

  // Glitter trail buffers (GLITTER_MAX é módulo-level: o pool é criado acima)
  const glitterWriteIdx = useRef(0);
  const glitterBuffers = useMemo(() => ({
    pos: new Float32Array(GLITTER_MAX * 3),
    col: new Float32Array(GLITTER_MAX * 3),
  }), []);

  // Color change point: where in life (0-1) the color switches
  const colorChangePoint = colorTransition !== 'none' ? 0.45 : 2.0; // >1 means no change

  // Realismo v3 — resolvido uma vez por burst (uniform 0/1 mantem o caminho legado bit-a-bit).

  // Shader uniforms — updated every frame from store
  const uniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(color) },
    uColor2: { value: new THREE.Color(secondaryColor || color) },
    uColorChangePoint: { value: colorChangePoint },
    uBaseSize: { value: baseSize },
    uCaliberScale: { value: caliber },
    uHDRMultiplier: { value: calibratedHdr },
    uTime: { value: 0 },
    uThermalSpeed: { value: thermalTransitionSpeed },
    uMaxEnergy: { value: getMaxEnergy(0) },
    uRealism: { value: realismOn ? 1 : 0 },
    uStretchGain: { value: starLook.stretch },
    uCoreHdr: { value: starLook.coreHdr },
    uHeadBias: { value: starLook.headBias },
  }), []);

  // Pre-compute blend configs (Screen for secondary elements)
  const screenBlend = useMemo(() => getThreeBlending('screen'), []);
  const additiveBlend = useMemo(() => getThreeBlending('additive'), []);

  const pistilUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(pistilColor) },
    uColor2: { value: new THREE.Color(pistilColor) },
    uColorChangePoint: { value: 2.0 },
    uBaseSize: { value: baseSize * 0.7 },
    uCaliberScale: { value: caliber },
    uHDRMultiplier: { value: calibratedHdr },
    uTime: { value: 0 },
    uThermalSpeed: { value: thermalTransitionSpeed },
    uMaxEnergy: { value: getMaxEnergy(0) },
    uRealism: { value: realismOn ? 1 : 0 },
    uStretchGain: { value: 0.8 },
    uCoreHdr: { value: 0.8 },
    uHeadBias: { value: 0.35 },
  }), []);

  const afterglowUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(color) },
    uOpacity: { value: 0 },
    uTime: { value: 0 },
    uAfterglowIntensity: { value: calibratedAfterglow },
  }), []);

  // Smoke billboard uniforms
  const smokeUniforms = useMemo(() => ({
    uSmokeColor: { value: new THREE.Color(color) },
    uSmokeOpacity: { value: 0.06 },
    uTime: { value: 0 },
    uBurstLight: { value: new THREE.Color(color) },
    uBurstLightEnergy: { value: 0 },
    uBurstWorld: { value: new THREE.Vector3() },
    uBacklight: { value: starLook.smokeBacklight },
  }), []);

  const flashUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(secondaryColor || color) },
    uIntensity: { value: 0 },
  }), []);

  // Pre-allocated per-smoke uniform objects to avoid spread allocation per render
  const SMOKE_POOL_SIZE = 16;
  const perSmokeUniforms = useMemo(() =>
    Array.from({ length: SMOKE_POOL_SIZE }, () => ({
      uSmokeColor: smokeUniforms.uSmokeColor,
      uSmokeOpacity: smokeUniforms.uSmokeOpacity,
      uTime: smokeUniforms.uTime,
      uBurstLight: smokeUniforms.uBurstLight,
      uBurstLightEnergy: smokeUniforms.uBurstLightEnergy,
      uBurstWorld: smokeUniforms.uBurstWorld,
      uBacklight: smokeUniforms.uBacklight,
      aAge: { value: 0 },
      aMaxAge: { value: 1 },
      aScale: { value: 1 },
      aSeed: { value: 0 },
    })),
    [smokeUniforms]
  );

  // Crossette sub-bursts with stable IDs for React keys
  const crossetteRef = useRef<{ id: number; particles: ParticleState[] }[]>([]);
  const crossetteTriggered = useRef(new Set<number>());
  const crossetteIdCounter = useRef(0);

  // Fix: clear crossette state on pattern/color change to prevent stale sub-breaks
  useEffect(() => {
    crossetteTriggered.current.clear();
    crossetteRef.current = [];
    crossetteIdCounter.current = 0;
  }, [pattern, color]);

  const burstEnergyRef = useRef(0);

  useFrame((_, delta) => {
    if (!pointsRef.current || !particlesRef.current || progress <= 0) return;
    if (simulationPaused && simulationTime === undefined) return;
    const particles = particlesRef.current;

    const dt = simulationTime === undefined ? Math.min(delta, 0.05) : Math.max(0, simulationTime - initTimeRef.current);
    if (simulationTime !== undefined && dt === 0) return;
    initTimeRef.current += dt;
    const time = initTimeRef.current;

    // Cache position tuple (avoid repeated cast + index per frame)
    const px = position[0], py = position[1], pz = position[2];
    // Particulas vivem no referencial local do burst: o chao fica abaixo da
    // abertura, nao no plano da abertura (antes a metade de baixo achatava).
    stepModsRef.current.groundY = -py;
    crossetteModsRef.current.groundY = -py;

    // Step physics using store-driven drag and wind (formulation override if present)
    // Per-particle drag: base drag * material density coefficient
    const baseDrag = (formMods ? formMods.dragOverride : starDrag) * (visualCalibration?.dragMultiplier ?? 1);
    const dragCoeffs = particleDragCoeffs.current;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.life < p.maxLife) {
        // Detonation envelope: particles ramp to full velocity over first 1% of life
        // (short + high floor to avoid slow-motion look while preserving break impulse)
        const lifeRatio = p.life / p.maxLife;
        const detonationMult = lifeRatio < 0.01 ? 0.6 + (lifeRatio / 0.01) * 0.4 : 1.0;

        
        // Per-particle drag from material density
        const particleDrag = baseDrag * dragCoeffs[i];
        // Chrysanthemum tip curl: progressive gravity after 70% life
        // Mutate stepMods in-place to avoid 120k object allocations/s
        const tipCurlMods = stepModsRef.current;
        tipCurlMods.tipCurlFactor = pattern === 'chrysanthemum' ? 2.5 : undefined;
        tipCurlMods.tipCurlLifeRatio = pattern === 'chrysanthemum' ? lifeRatio : undefined;
        tipCurlMods.willowDroop = pattern === 'willow';
        tipCurlMods.willowLifeRatio = pattern === 'willow' ? lifeRatio : undefined;
        tipCurlMods.horsetailDroop = pattern === 'horsetail';
        tipCurlMods.horsetailLifeRatio = pattern === 'horsetail' ? lifeRatio : undefined;
        // Correntes de ar de baixa frequencia — organicidade nos rastros longos.
        tipCurlMods.airCurrent = ballisticsOn ? starProfile.airCurrent : undefined;
        tipCurlMods.airTime = ballisticsOn ? time : undefined;
        tipCurlMods.coconutPhase = pattern === 'coconut_tree'
          ? (lifeRatio < 0.3 ? 'ascent' : lifeRatio < 0.6 ? 'spread' : 'droop')
          : undefined;
        stepParticle(p, dt * detonationMult, windVec, particleDrag, tipCurlMods);

        // Glitter trail: emit micro-particles from active stars (pool, zero-GC)
        if (trailType === 'glitter' && !noTrail && p.life > 0.1 && Math.random() < 0.15) {
          if (glitterCount.current < GLITTER_MAX) {
            writeGlitterParticle(glitterPool[glitterCount.current], p);
            glitterCount.current++;
          } else {
            writeGlitterParticle(glitterPool[glitterWriteIdx.current % GLITTER_MAX], p);
            glitterWriteIdx.current++;
          }
        }

      }

      // Crossette: sub-burst when star reaches ~40% life.
      // Real crossettes split into 4 ORTHOGONAL arms (Weingart §VII / Grizzly chart) —
      // not random spherical scatter.
      if (pattern === 'crossette' && p.life > p.maxLife * 0.4 && !crossetteTriggered.current.has(i)) {
        crossetteTriggered.current.add(i);
        const subCount = 4;
        const subParticles: ParticleState[] = [];
        const sp = breakSpeed * 0.32;
        // Build orthonormal basis around current velocity for a "+" cross perpendicular to flight
        const vMag = Math.hypot(p.vx, p.vy, p.vz) || 1;
        const fx = p.vx / vMag, fy = p.vy / vMag, fz = p.vz / vMag;
        // Right vector ⟂ forward (handles fy≈±1)
        const rxRaw = -fz, ryRaw = 0, rzRaw = fx;
        const rMag = Math.hypot(rxRaw, ryRaw, rzRaw) || 1;
        const rx = rxRaw / rMag, ry = ryRaw / rMag, rz = rzRaw / rMag;
        // Up = forward × right
        const ux = fy * rz - fz * ry;
        const uy = fz * rx - fx * rz;
        const uz = fx * ry - fy * rx;
        // 4 arms: ±right, ±up — true cross
        const dirs = [
          [rx, ry, rz], [-rx, -ry, -rz],
          [ux, uy, uz], [-ux, -uy, -uz],
        ];
        for (let j = 0; j < subCount; j++) {
          const [dx, dy, dz] = dirs[j];
          subParticles.push({
            x: p.x, y: p.y, z: p.z,
            vx: dx * sp + p.vx * 0.15,
            vy: dy * sp + p.vy * 0.15,
            vz: dz * sp + p.vz * 0.15,
            life: 0, maxLife: starLifetime * 0.4, brightness: 1,
          });
        }
        crossetteRef.current.push({ id: crossetteIdCounter.current++, particles: subParticles });
        setRenderTick(t => t + 1);
      }

      posBuffer[i * 3] = p.x;
      posBuffer[i * 3 + 1] = p.y;
      posBuffer[i * 3 + 2] = p.z;
      lifeBuffer[i] = p.life;
      maxLifeBuffer[i] = p.maxLife;
      brightnessBuffer[i] = p.brightness;
      velocityBuffer[i * 3] = p.vx;
      velocityBuffer[i * 3 + 1] = p.vy;
      velocityBuffer[i * 3 + 2] = p.vz;
    }

    // Step pistil particles
    // Pistil ignites simultaneously with main break (Weingart §VI: pistil is concurrent, not delayed).
    if (pistilParticlesRef.current && pistilPointsRef.current) {
      const pp = pistilParticlesRef.current;
      for (let i = 0; i < pp.length; i++) {
        if (pp[i].life < pp[i].maxLife) stepParticle(pp[i], dt, windVec, starDrag * 0.8, stepModsRef.current);
        pistilBuffers.pos[i * 3] = pp[i].x;
        pistilBuffers.pos[i * 3 + 1] = pp[i].y;
        pistilBuffers.pos[i * 3 + 2] = pp[i].z;
        pistilBuffers.life[i] = pp[i].life;
        pistilBuffers.maxLife[i] = pp[i].maxLife;
        pistilBuffers.brightness[i] = pp[i].brightness;
        pistilBuffers.velocity[i * 3] = pp[i].vx;
        pistilBuffers.velocity[i * 3 + 1] = pp[i].vy;
        pistilBuffers.velocity[i * 3 + 2] = pp[i].vz;
      }
      const pGeo = pistilPointsRef.current.geometry;
      for (let k = 0; k < PISTIL_ATTRS.length; k++) {
        const a = pGeo.getAttribute(PISTIL_ATTRS[k]) as THREE.BufferAttribute;
        if (a) a.needsUpdate = true;
      }
      const pMat = pistilPointsRef.current.material as THREE.ShaderMaterial;
      pMat.uniforms.uTime.value = time;
      pMat.uniforms.uColor.value.copy(pistilColorObj);
      pMat.uniforms.uColor2.value.copy(pistilColorObj);
      pMat.uniforms.uColorChangePoint.value = 2.0;
      pMat.uniforms.uHDRMultiplier.value = calibratedHdr;
      pMat.uniforms.uBaseSize.value = baseSize * 0.7;
      pMat.uniforms.uThermalSpeed.value = thermalTransitionSpeed;
      pMat.uniforms.uMaxEnergy.value = MAX_ENERGY_0;
      pMat.uniforms.uRealism.value = realismOn ? 1 : 0;
    }

    // Step glitter trail particles (pool fixo — swap-and-pop por cópia de campos)
    if (glitterRef.current && glitterCount.current > 0) {
      const gp = glitterPool;
      let i = glitterCount.current - 1;
      // Faisca de rastro (carvao/titanio): grao minusculo ⇒ area/massa alta ⇒
      // freia MUITO antes da ogiva principal. Sem isso o rastro acompanha a
      // estrela e vira "cometa duplo" em vez de cauda que fica para tras.
      const gDrag = starDrag * trailDragFactor;
      while (i >= 0) {
        const g = gp[i];
        g.life += dt;
        if (ballisticsOn) {
          g.vy += GRAVITY * dt * 0.5;
          const sp2 = Math.sqrt(g.vx * g.vx + g.vy * g.vy + g.vz * g.vz);
          if (sp2 > 0.01) {
            const decel = Math.min(gDrag * sp2 * dt, 0.95);
            g.vx -= g.vx * decel;
            g.vy -= g.vy * decel;
            g.vz -= g.vz * decel;
          }
          g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
          // Afterglow: brasa nao apaga em degrau — cai exponencial com cauda.
          const lr = g.life / g.maxLife;
          g.brightness = emberTailOn
            ? emberTail(lr, true)
            : Math.max(0, Math.exp(-2.2 * lr) * (1 - lr * lr * 0.85));
        } else {
          g.vy += GRAVITY * dt * 0.5;
          g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
          g.brightness = emberTail(g.life / g.maxLife, emberTailOn);
        }
        if (g.life > g.maxLife) {
          const last = glitterCount.current - 1;
          if (i !== last) copyParticle(g, gp[last]);
          glitterCount.current = last;
          if (i >= glitterCount.current) i--;
          continue; // senao, re-checa o elemento trocado no mesmo indice
        }
        i--;
      }
      const gCount = Math.min(glitterCount.current, GLITTER_MAX);
      for (let i = 0; i < gCount; i++) {
        glitterBuffers.pos[i * 3] = gp[i].x;
        glitterBuffers.pos[i * 3 + 1] = gp[i].y;
        glitterBuffers.pos[i * 3 + 2] = gp[i].z;
        const fade = gp[i].brightness;
        glitterBuffers.col[i * 3] = baseColor.r * fade * 0.8;
        glitterBuffers.col[i * 3 + 1] = baseColor.g * fade * 0.7;
        glitterBuffers.col[i * 3 + 2] = baseColor.b * fade * 0.5;
      }
      const gGeo = glitterRef.current.geometry;
      gGeo.setDrawRange(0, gCount);
      const gPosAttr = gGeo.getAttribute('position') as THREE.BufferAttribute;
      const gColAttr = gGeo.getAttribute('color') as THREE.BufferAttribute;
      if (gPosAttr) gPosAttr.needsUpdate = true;
      if (gColAttr) gColAttr.needsUpdate = true;
    }


    // Step crossette sub-particles with store wind/drag
    for (const entry of crossetteRef.current) {
      for (const sp of entry.particles) {
        if (sp.life < sp.maxLife) stepParticle(sp, dt, windVec, starDrag * 1.5, crossetteModsRef.current);
      }
    }

    // Update GPU buffers
    const geo = pointsRef.current.geometry;
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const lifeAttr = geo.getAttribute('aLife') as THREE.BufferAttribute;
    const maxLifeAttr = geo.getAttribute('aMaxLife') as THREE.BufferAttribute;
    const brightAttr = geo.getAttribute('aBrightness') as THREE.BufferAttribute;
    const velAttr = geo.getAttribute('aVelocity') as THREE.BufferAttribute;
    if (posAttr) { posAttr.needsUpdate = true; }
    if (lifeAttr) { lifeAttr.needsUpdate = true; }
    if (maxLifeAttr) { maxLifeAttr.needsUpdate = true; }
    if (brightAttr) { brightAttr.needsUpdate = true; }
    if (velAttr) { velAttr.needsUpdate = true; }

    // ── Live-update uniforms from store ──
    const mat = pointsRef.current.material as THREE.ShaderMaterial;
    mat.uniforms.uTime.value = time;
    mat.uniforms.uColor.value.copy(baseColor);
    mat.uniforms.uColor2.value.copy(secondaryColorObj);
    mat.uniforms.uColorChangePoint.value = colorChangePoint;
    mat.uniforms.uHDRMultiplier.value = calibratedHdr;
    mat.uniforms.uBaseSize.value = baseSize;
    mat.uniforms.uThermalSpeed.value = thermalTransitionSpeed;
    mat.uniforms.uMaxEnergy.value = MAX_ENERGY_0;
    mat.uniforms.uRealism.value = realismOn ? 1 : 0;
    mat.uniforms.uStretchGain.value = starLook.stretch;
    mat.uniforms.uCoreHdr.value = starLook.coreHdr;
    mat.uniforms.uHeadBias.value = starLook.headBias;

    // Energia radiativa do burst neste instante — dirige fumaca e luz dinamica.
    // Sai do MESMO relogio do show (progress), entao acompanha audio e fisica.
    const burstEnergy = realismOn
      ? Math.max(0, starRadiance(Math.min(1, progress)) * calibratedFlash)
      : 0;
    smokeUniforms.uBurstLight.value.copy(baseColor);
    smokeUniforms.uBurstLightEnergy.value = burstEnergy * 0.5;
    smokeUniforms.uBacklight.value = realismOn ? starLook.smokeBacklight : 0;
    if (groupRef.current) {
      groupRef.current.getWorldPosition(smokeUniforms.uBurstWorld.value);
    } else {
      smokeUniforms.uBurstWorld.value.set(px, py, pz);
    }
    burstEnergyRef.current = burstEnergy;
    {
      const flashWin = pattern === 'dahlia' ? 0.07 : 0.05;
      const f = Math.max(0, 1 - progress / flashWin);
      flashUniforms.uColor.value.copy(secondaryColor ? secondaryColorObj : baseColor);
      flashUniforms.uIntensity.value = calibratedFlash * f * f * (pattern === 'dahlia' ? 1.2 : 0.9);
    }

    // ── Afterglow cloud (duration + intensity from store) ──
    if (afterglowRef.current) {
       const afterglowMaxProgress = afterglowDuration * 0.5 / (starLifetime + afterglowDuration);
       const afterglowProgress = Math.max(0, progress - 0.05);
       const spread = burstSpread * 0.3 * Math.min(1, afterglowProgress * 4);
       afterglowRef.current.scale.setScalar(spread);
       const amat = afterglowRef.current.material as THREE.ShaderMaterial;
       const afterglowFade = Math.max(0, 1 - progress / Math.max(0.1, afterglowMaxProgress));
       amat.uniforms.uOpacity.value = 0.08 * afterglowFade * afterglowFade;
      amat.uniforms.uTime.value = time;
      amat.uniforms.uAfterglowIntensity.value = calibratedAfterglow;
    }

    // ── Volumetric Smoke Billboards (Niagara SubUV) ──
    // Spawn smoke puffs when burst reaches ~20% progress (muta o pool, zero alloc)
    if (progress > 0.15 && !smokeSpawned.current && sceneSettings.smokeRenderQuality !== 'off') {
      smokeSpawned.current = true;
      setRenderTick(t => t + 1);
      for (let i = 0; i < SMOKE_COUNT; i++) {
        const sp = smokeParticles[i];
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = burstSpread * 0.15;
        const seedVal = Math.random();
        const sinPhi = Math.sin(phi);
        // Turbulência: constantes resolvidas UMA vez no spawn (antes: hash01/frame).
        const turbSeedVal = hash01(seedVal * 127 + i);
        sp.x = sinPhi * Math.cos(theta) * r;
        sp.y = Math.cos(phi) * r + burstSpread * 0.1;
        sp.z = sinPhi * Math.sin(theta) * r;
        sp.vx = sinPhi * Math.cos(theta) * 0.3 + windVec[0] * 0.1;
        sp.vy = 0.2 + Math.random() * 0.3;
        sp.vz = sinPhi * Math.sin(theta) * 0.3 + windVec[2] * 0.1;
        sp.age = 0;
        sp.maxAge = 3 + Math.random() * 5;
        sp.scale = 2 + Math.random() * 3.5;
        sp.seed = seedVal;
        sp.turbFreqX = 0.3 + turbSeedVal * 0.4;
        sp.turbFreqZ = 0.25 + turbSeedVal * 0.35;
        sp.turbAmp = 0.02 + turbSeedVal * 0.03;
        sp.phaseX = seedVal * 10;
        sp.phaseZ = seedVal * 7;
        sp.active = true;
      }
    }

    // Step smoke particles with turbulence drift and fluid grid modulation
    // Step smoke: update time and set warm/cool smoke color per-particle
    smokeUniforms.uTime.value = time;
    // Base smoke color varies: warm gray #776655 vs cool gray #667788
    smokeUniforms.uSmokeColor.value.copy(baseColor.r > 0.5 ? _warmSmokeColor : _coolSmokeColor);
    smokeUniforms.uSmokeOpacity.value = (sceneSettings.smokeRenderQuality === 'high' ? 0.07 : 0.035)
      * (visualCalibration?.smokeOpacityMultiplier ?? 1);

    // Read fluid density for smoke modulation if available
    const fluidGrid = (window as any).__niagaraFluidGrid;

    for (let i = 0; i < smokeParticles.length; i++) {
      const sp = smokeParticles[i];
      if (!sp.active) continue;
      sp.age += dt;

      const turbFreqX = sp.turbFreqX;
      const turbFreqZ = sp.turbFreqZ;
      const turbAmp = sp.turbAmp;

      
      // Sample turbulent wind field at smoke world position (100% influence)
      const worldX = px + sp.x;
      const worldY = py + sp.y;
      const worldZ = pz + sp.z;
      windField.sampleInto(worldX, worldY, worldZ, 'smoke', _windOut);
      const windX = _windOut[0], windY = _windOut[1], windZ = _windOut[2];
      
      sp.x += sp.vx * dt + windX * dt + fastSin(time * turbFreqX + sp.phaseX) * turbAmp;
      sp.y += sp.vy * dt + windY * dt;
      sp.z += sp.vz * dt + windZ * dt + fastCos(time * turbFreqZ + sp.phaseZ) * turbAmp;
      sp.vy *= 0.994;
      
      const mesh = smokeMeshRefs.current[i];
      if (mesh) {
        mesh.position.set(sp.x, sp.y, sp.z);
        const lifeRatio = sp.age / sp.maxAge;
        const expansion = sp.scale * (0.5 + lifeRatio * 3.5);
        mesh.scale.setScalar(expansion);
        mesh.visible = sp.age < sp.maxAge;
        
        // Update pre-allocated per-smoke uniforms
        if (i < SMOKE_POOL_SIZE) {
          perSmokeUniforms[i].aAge.value = sp.age;
          perSmokeUniforms[i].aMaxAge.value = sp.maxAge;
          perSmokeUniforms[i].aScale.value = sp.scale;
          perSmokeUniforms[i].aSeed.value = sp.seed;
        }
        
        // Modulate opacity by fluid grid density if available
        if (fluidGrid && mesh.material) {
          const fluidWorldX = px + sp.x;
          const fluidWorldZ = pz + sp.z;
          const density = readDensityAt(fluidGrid as FluidGrid, fluidWorldX, fluidWorldZ);
          const fluidBoost = 1 + density * 0.4;
          (mesh.material as any).uniforms.uSmokeOpacity.value = smokeUniforms.uSmokeOpacity.value * fluidBoost;
        }
      }
    }
  });

  if (progress <= 0 || progress > 1.1) return null;

  // Apply angleOffset rotation to the group
  const groupRotation: [number, number, number] = [0, 0, angleOffset ? -(angleOffset * Math.PI) / 180 : 0];

  return (
    <group ref={groupRef} position={position} rotation={groupRotation}>
      {/* Main burst particles */}
      <points ref={pointsRef} frustumCulled={false}>
        <bufferGeometry drawRange={{ start: 0, count: starCount }}>
          <bufferAttribute attach="attributes-position" args={[posBuffer, 3]} />
          <bufferAttribute attach="attributes-aLife" args={[lifeBuffer, 1]} />
          <bufferAttribute attach="attributes-aMaxLife" args={[maxLifeBuffer, 1]} />
          <bufferAttribute attach="attributes-aBrightness" args={[brightnessBuffer, 1]} />
          <bufferAttribute attach="attributes-aVelocity" args={[velocityBuffer, 3]} />
          
        </bufferGeometry>
        <shaderMaterial
          vertexShader={BURST_VERTEX}
          fragmentShader={BURST_FRAGMENT}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={additiveBlend.blending}
          blendEquation={additiveBlend.blendEquation}
          blendSrc={additiveBlend.blendSrc as any}
          blendDst={additiveBlend.blendDst as any}
        />
      </points>

      {/* Pistil inner burst — smaller, different color */}
      {hasPistil && pistilCount > 0 && (
        <points ref={pistilPointsRef} frustumCulled={false}>
          <bufferGeometry drawRange={{ start: 0, count: pistilCount }}>
            <bufferAttribute attach="attributes-position" args={[pistilBuffers.pos, 3]} />
            <bufferAttribute attach="attributes-aLife" args={[pistilBuffers.life, 1]} />
            <bufferAttribute attach="attributes-aMaxLife" args={[pistilBuffers.maxLife, 1]} />
            <bufferAttribute attach="attributes-aBrightness" args={[pistilBuffers.brightness, 1]} />
            <bufferAttribute attach="attributes-aVelocity" args={[pistilBuffers.velocity, 3]} />
          </bufferGeometry>
          <shaderMaterial
            vertexShader={BURST_VERTEX}
            fragmentShader={BURST_FRAGMENT}
            uniforms={pistilUniforms}
            transparent
            depthWrite={false}
            blending={additiveBlend.blending}
            blendEquation={additiveBlend.blendEquation}
            blendSrc={additiveBlend.blendSrc as any}
            blendDst={additiveBlend.blendDst as any}
          />
        </points>
      )}

      {/* Glitter trail particles */}
      {trailType === 'glitter' && (
        <points ref={glitterRef} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[glitterBuffers.pos, 3]} />
            <bufferAttribute attach="attributes-color" args={[glitterBuffers.col, 3]} />
          </bufferGeometry>
          <pointsMaterial
            size={getParticleSize(caliber) * 0.06}
            vertexColors
            transparent
            opacity={0.7}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            sizeAttenuation
          />
        </points>
      )}

      {/* Crossette sub-bursts */}
      {crossetteRef.current.map((entry) => (
        <CrossetteSubBurst key={entry.id} particles={entry.particles} color={color} caliber={caliber} windVec={windVec} drag={starDrag} />
      ))}

      {/* Opening flash (realismo): sprite curto, nucleo HDR, separado das estrelas */}
      {realismOn && progress < (pattern === 'dahlia' ? 0.07 : 0.05) && (
        <mesh scale={(2.5 + caliber * 1.6) * (pattern === 'dahlia' ? 1.3 : 1)} frustumCulled={false}>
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

      {/* Burst flash (legado) — Screen blending. Dahlia: 2.5x intensity, faster decay */}
      {!realismOn && progress < (pattern === 'dahlia' ? 0.12 : 0.08) && (
        <mesh>
          <sphereGeometry args={[1.0 + caliber * (pattern === 'dahlia' ? 1.5 : 1.0), 16, 16]} />
          <meshBasicMaterial
            color={secondaryColor || color}
            transparent
            opacity={calibratedFlash * (pattern === 'dahlia' ? 0.5 : 0.2) * (1 - progress / (pattern === 'dahlia' ? 0.12 : 0.08))}
            blending={screenBlend.blending}
            blendEquation={screenBlend.blendEquation}
            blendSrc={screenBlend.blendSrc as any}
            blendDst={screenBlend.blendDst as any}
            depthWrite={false}
            depthTest
          />
        </mesh>
      )}

      {/* Secondary flash ring (legado) — Screen blending. Dahlia: 2.5x boost */}
      {!realismOn && progress < (pattern === 'dahlia' ? 0.18 : 0.12) && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[caliber * 0.5 + progress * 40, caliber * 0.8 + progress * 45, 32]} />
          <meshBasicMaterial
            color={secondaryColor || color}
            transparent
            opacity={calibratedFlash * (pattern === 'dahlia' ? 0.3 : 0.12) * (1 - progress / (pattern === 'dahlia' ? 0.18 : 0.12))}
            blending={screenBlend.blending}
            blendEquation={screenBlend.blendEquation}
            blendSrc={screenBlend.blendSrc as any}
            blendDst={screenBlend.blendDst as any}
            depthWrite={false}
            depthTest
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Afterglow cloud — Screen blending for energy conservation */}
      <mesh ref={afterglowRef} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={FLASH_VERTEX}
          fragmentShader={AFTERGLOW_FRAGMENT}
          uniforms={afterglowUniforms}
          transparent
          depthWrite={false}
          blending={screenBlend.blending}
          blendEquation={screenBlend.blendEquation}
          blendSrc={screenBlend.blendSrc as any}
          blendDst={screenBlend.blendDst as any}
        />
      </mesh>

      {/* Volumetric smoke billboards — Niagara SubUV turbulent puffs */}
      {smokeSpawned.current && smokeParticles.map((_sp, i) => i < SMOKE_POOL_SIZE ? (
        <mesh
          key={`smoke-${i}`}
          ref={(el) => { smokeMeshRefs.current[i] = el; }}
          visible={false}
          frustumCulled={false}
        >
          <planeGeometry args={[1, 1]} />
          <shaderMaterial
            vertexShader={SMOKE_VERTEX}
            fragmentShader={SMOKE_FRAGMENT}
            uniforms={perSmokeUniforms[i]}
            transparent
            depthWrite={false}
            depthTest
            side={THREE.DoubleSide}
          />
        </mesh>
      ) : null)}

      {/* Ground illumination — reduced intensity per V-Ray/Blender rules */}
      {progress < 0.5 && (
        <pointLight
          color={color}
          intensity={(realismOn
            // Stefan-Boltzmann: pico no break, queda ^4 — em vez da rampa linear.
            ? Math.max(0, starRadiance(Math.min(1, progress * 2)))
            : Math.max(0, 1 - progress * 2)
          ) * caliber * 1.0 * calibratedFlash * GROUND_LIGHT_SCALE}
          distance={burstSpread * 3}
          decay={2}
        />
      )}
    </group>
  );
}

// ── Crossette Sub-Burst (now uses store wind/drag) ──────────────────

function CrossetteSubBurst({
  particles,
  color,
  caliber,
  windVec,
  drag,
}: {
  particles: ParticleState[];
  color: string;
  caliber: number;
  windVec: [number, number, number];
  drag: number;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  // Pre-allocate buffers once based on particle count
  const buffers = useMemo(() => ({
    pos: new Float32Array(particles.length * 3),
    col: new Float32Array(particles.length * 3),
  }), [particles.length]);
  const baseColor = useMemo(() => new THREE.Color(color), [color]);

  useFrame(() => {
    if (!pointsRef.current) return;
    const { pos, col } = buffers;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      const fade = p.brightness;
      col[i * 3] = baseColor.r * fade * 1.1;
      col[i * 3 + 1] = baseColor.g * fade * 0.95;
      col[i * 3 + 2] = baseColor.b * fade * 0.85;
    }

    const geo = pointsRef.current.geometry;
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = geo.getAttribute('color') as THREE.BufferAttribute;
    if (posAttr) posAttr.needsUpdate = true;
    if (colAttr) colAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffers.pos, 3]} />
        <bufferAttribute attach="attributes-color" args={[buffers.col, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={getParticleSize(caliber) * 0.1}
        vertexColors
        transparent
        opacity={0.9}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}
