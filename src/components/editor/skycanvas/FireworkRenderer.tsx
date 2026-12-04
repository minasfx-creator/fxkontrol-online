/**
 * FireworkRenderer — FireworkBurst particle system, TimelineEffects orchestrator,
 * LiveSFXEffects, and supporting helpers extracted from SkyCanvas.
 */
import React, { useRef, useMemo, useEffect, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useProjectStore } from '@/store/useProjectStore';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';
import { enrichEffectFromFwe } from '@/data/finalePresetEnrichment';
import {
  resolveMinePresetId,
  resolveCakeShotPresetId,
  resolveShellPresetId,
  FINALE_SHELL_PRESETS,
  type ShellPreset,
} from '@/data/finalePresets';
import { useSceneStore } from '@/store/useSceneStore';
import { useLiveSfxStore } from '@/store/useLiveSfxStore';
import { useLOD } from '@/hooks/useLOD';
import { getLiftTime, getBreakHeight, getRocketApogee, getBreakSpeed, getTypedPrefire, getTypedDuration, getStarLifetime, type FinalePartType } from '@/lib/pyroPhysics';
import { useTerrainHeightCache } from '@/hooks/useTerrainHeightCache';
import { parseVDL, vdlToEffect } from '@/lib/vdlParser';
import { temporalFlicker, getFlickerParams, strobeFlicker, getCombustionHdrBoost } from '@/lib/pyroNoise';
import { updateFrustum, isSphereInFrustum } from '@/lib/frustumCuller';
import { clampNiagaraHDR, getNiagaraBudgets } from '@/lib/niagaraBlenderRules';
import { isEnabled } from '@/lib/featureFlags';
import { thermalColor, autoMatchFormulation } from '@/render_ultra/fireworks/particleChemistry';
import { getBurstConfig, type BurstPattern } from '@/render_ultra/fireworks/burstSimulation';
import { getAtlasTempKAtTNorm } from '@/render_ultra/fireworks/effectFrameAtlas';
import { useSfxEngine, resumeSfxContext } from '@/hooks/useSfxEngine';
import {
  hexToCompound,
  getEffectById,
  getWindForce,
  getWindAtPosition,
  getAdaptiveExposure,
  GRAVITY,
  _posQuat, _effQuat, _pitchQuat, _posEuler, _effEuler, _launchDir, _pitchAxis,
} from './sharedState';
import {
  CometEffect,
  ShockwaveEffect,
  MultiBurstEffect,
  FanEffect,
  MineEffect,
  RomanCandleEffect,
  WaterfallEffect,
  GerbEffect,
  FlameEffect,
  CryoJetEffect,
  LaserEffect,
  CakeEffect,
  ConfettiEffect,
  MovingHeadEffect,
  GenericFXFallback,
  PrefireShell,
  SmokeTrail,
  EmberParticles,
  SparkShower,
  FogMachineEffect,
  HazeMachineEffect,
  SnowMachineEffect,
  BubbleMachineEffect,
  GirandolaEffect,
  RocketEffect,
  WaterFountainEffect,
} from '../effects';
import { DEFAULT_PUMP_RAMP_S } from '@/lib/fountainPhysics';
import { fountainCueSpan, resolveFountainCue } from '@/lib/fountainCues';
import { withCaliber } from '@/lib/effectCaliber';
import { CO2_PROFILE, FLAME_PROFILE, gasJetSpan } from '@/lib/gasJetPhysics';
import { gasJetKindOf } from '@/lib/gasJetCues';
import GasJetEffect from '@/components/editor/effects/GasJetEffect';
import QuadcopterModel from '../QuadcopterModel';
import { useRenderCounter } from '@/hooks/useRenderCounter';

// ═══════════════════════════════════════════════════════════════════════
// GC-free pre-allocated singletons for render loop
// ═══════════════════════════════════════════════════════════════════════
const _rPosEuler = new THREE.Euler();
const _rPosQuat = new THREE.Quaternion();
const _rLaunchDir = new THREE.Vector3();
const _rPitchAxis = new THREE.Vector3();
const _rPitchQuat = new THREE.Quaternion();
const _rEffEuler = new THREE.Euler();
const _rEffQuat = new THREE.Quaternion();
const _smokeBlendColor = new THREE.Color();
const _smokeGrayTarget = new THREE.Color(0.35, 0.30, 0.25);
const _smokeBlendResult = new THREE.Color();

// ═══════════════════════════════════════════════════════════════════════
const STAR_VERTEX_SHADER = `
  attribute float aSize;
  attribute float aLife;
  varying vec3 vColor;
  varying float vLife;
  varying float vSize;
  void main() {
    vColor = color;
    vLife = aLife;
    vSize = aSize;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (6000.0 / -mvPos.z);
    gl_PointSize = clamp(gl_PointSize, 0.5, 192.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vLife;
  varying float vSize;

  void main() {
    vec2  uv   = gl_PointCoord - 0.5;
    float dist = length(uv);

    // ── Point-spread function layers ─────────────────────────────────────
    // Core: tight Gaussian — diffraction-limited hot nucleus
    float core   = exp(-dist * dist * 88.0);
    // Inner: colour-saturated emission zone
    float inner  = exp(-dist * dist * 22.0);
    // Outer: Lorentzian (Moffat β≈1) — physically closer to real optical
    // point-spread than a Gaussian; produces the characteristic soft "glow
    // skirt" seen on all aerial combustion sources.
    float moffat = 1.0 / (1.0 + dist * dist * 14.0);
    // Wide corona: extremely dim large-scale haze
    float corona = exp(-dist * dist * 2.6);

    // ── Alpha (soft, physics-motivated) ──────────────────────────────────
    float alpha = core + inner * 0.65 + moffat * 0.22 + corona * 0.04;
    float edge  = 1.0 - smoothstep(0.44, 0.50, dist);

    // ── Chromatic aberration at limb — prismatic diffraction ring ─────────
    // Stars are optical point sources; lenses and the human eye both show
    // wavelength-dependent PSF width → blue fringe inside, red outside.
    float ringDist = dist - 0.31;
    float ringMask = exp(-ringDist * ringDist * 130.0);
    // Fade chroma ring as star ages (less bright = less aberration)
    float chromaAge = max(0.0, 1.0 - vLife * 2.2);
    vec3  chromaShift = vec3(0.08, -0.01, 0.16) * ringMask * chromaAge;

    // ── Temperature-driven reference colours ─────────────────────────────
    // ~8500 K — peak of Mg/Al/Ti combustion
    vec3 blazeWhite  = vec3(1.24, 1.17, 1.10);
    // ~1600 K — dying Fe/C ember colour
    vec3 emberOrange = vec3(0.92, 0.27, 0.02);

    // ── Colour composition ────────────────────────────────────────────────
    // Layer 1: wide Moffat halo in the star's chemical colour
    vec3 col = vColor * moffat * 0.50;
    // Layer 2: inner zone — pull toward saturated chemical colour
    col = mix(col, vColor * 1.14, inner * 0.62);
    // Layer 3: core — white-hot blaze overrides chemical colour
    col = mix(col, blazeWhite, core * 0.64);
    // Layer 4: chromatic limb fringe
    col += chromaShift;

    // Youth incandescence: first ~25 % of life = extra white flash
    // (models the initial ignition overpressure / peak temperature spike)
    float youth = max(0.0, 1.0 - vLife * 4.0);
    col += blazeWhite * youth * 0.44;

    // Ember tail: last ~35 % of life → warm orange-red glow
    // (models cooling combustion residue — Fe₂O₃ / carbon char)
    float emberT = smoothstep(0.65, 1.0, vLife);
    col = mix(col, emberOrange, emberT * 0.50);

    // Limb darkening: gentle intensity roll-off toward particle edge
    // (analogous to solar limb darkening — less column depth at edge)
    col *= max(0.55, 1.0 - dist * 0.28);

    gl_FragColor = vec4(col, alpha * edge);
  }
`;

// ── v2 Shader: velocity-stretched sprite + HDR break flash + ember ramp ──
// Pass 1 of realism refinement. Projects current per-particle velocity into
// screen-space to elongate the sprite along the motion vector ("riscar o céu"),
// adds an exponential break-flash HDR boost in the first ~80ms after spawn,
// and lerps the dying star color toward an amber ember tone.
const STAR_VERTEX_SHADER_V2 = `
  attribute float aSize;
  attribute float aLife;
  attribute vec3 aVel;
  varying vec3 vColor;
  varying float vLife;
  varying float vSize;
  varying vec2 vVelDir;
  varying float vSpeedFactor;
  void main() {
    vColor = color;
    vLife = aLife;
    vSize = aSize;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    // Project a small velocity offset into clip space to derive screen direction
    vec4 mvVelEnd = modelViewMatrix * vec4(position + aVel * 0.04, 1.0);
    vec4 clipP = projectionMatrix * mvPos;
    vec4 clipE = projectionMatrix * mvVelEnd;
    vec2 sp = clipP.xy / max(0.0001, clipP.w);
    vec2 se = clipE.xy / max(0.0001, clipE.w);
    vec2 d = se - sp;
    float dlen = length(d);
    vVelDir = dlen > 0.0001 ? d / dlen : vec2(0.0, 1.0);
    vSpeedFactor = clamp(dlen * 65.0, 0.0, 1.0);
    gl_PointSize = aSize * (6000.0 / -mvPos.z);
    gl_PointSize = clamp(gl_PointSize, 0.5, 192.0);
    gl_Position = clipP;
  }
`;

const STAR_FRAGMENT_SHADER_V2 = `
  varying vec3 vColor;
  varying float vLife;
  varying float vSize;
  varying vec2 vVelDir;
  varying float vSpeedFactor;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    // Velocity-aligned frame: stretch sprite along motion, squash across it
    vec2 vT = vec2(-vVelDir.y, vVelDir.x);
    vec2 uvAligned = vec2(dot(uv, vT), dot(uv, vVelDir));
    float stretch = 1.0 + vSpeedFactor * 1.6;
    uvAligned.x *= stretch;        // narrower across velocity
    uvAligned.y /= stretch;        // longer along velocity
    float dist = length(uvAligned);

    float core = exp(-dist * dist * 80.0);
    float inner = exp(-dist * dist * 25.0);
    float outer = exp(-dist * dist * 8.0);
    float alpha = core * 1.0 + inner * 0.7 + outer * 0.15;

    vec3 whiteHot = vec3(1.18, 1.08, 0.90);
    vec3 col = mix(vColor, whiteHot, core * 0.45);
    col += vColor * outer * 0.35;

    // Ember temperature ramp — dying stars warm toward amber
    // (Planckian-locus inspired; chem layer still owns absolute brightness)
    vec3 emberHue = vec3(1.0, 0.34, 0.08);
    float emberMix = smoothstep(0.55, 0.95, vLife);
    col = mix(col, emberHue * (0.45 + vColor.r * 0.55), emberMix * 0.55);

    // Break flash — HDR pop in first ~80ms, decays exp(-life*35)*5.5
    // Pushes color above 1.0 → bloom amplifies → perceived flash
    float breakFlash = exp(-vLife * 35.0) * 5.5;
    col += vColor * breakFlash + whiteHot * breakFlash * 0.45;

    // Youth retention (preserved from v1)
    float youth = max(0.0, 1.0 - vLife * 4.0);
    col += mix(vColor, whiteHot, 0.4) * youth * 0.30;

    float edge = 1.0 - smoothstep(0.42, 0.5, dist);
    gl_FragColor = vec4(col, alpha * edge);
  }
`;

let _starMaterialInstance: THREE.ShaderMaterial | null = null;
let _starMaterialV2Instance: THREE.ShaderMaterial | null = null;
let _starMaterialVersion = 0;
function _sharedStarMaterial(): THREE.ShaderMaterial {
  // Lazy: pick v2 shader at first call if flag is on, fall back otherwise.
  // Singleton per-shader so we don't churn programs.
  const useV2 = isEnabled('r_star_stretch_v2');
  if (useV2) {
    if (!_starMaterialV2Instance) {
      _starMaterialV2Instance = new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX_SHADER_V2,
        fragmentShader: STAR_FRAGMENT_SHADER_V2,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
      });
      _starMaterialVersion++;
    }
    return _starMaterialV2Instance;
  }
  if (!_starMaterialInstance) {
    _starMaterialInstance = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    _starMaterialVersion++;
  }
  return _starMaterialInstance;
}

// ═══════════════════════════════════════════════════════════════════════
// buildPresetVelocities — Geometry-aware initializer for FWsim ShellPresets
// (rev6 geometries: ring/double-ring/saturn-ring/heart/smiley/bow-tie/
//  cluster-diadem/jellyfish/half-half). Returns the same shape as the
// generic velocity initializer so the per-frame physics loop is reused.
// ═══════════════════════════════════════════════════════════════════════
function previewRandom(key: string) {
  let state = 2166136261;
  for (let i = 0; i < key.length; i++) {
    state = Math.imul(state ^ key.charCodeAt(i), 16777619);
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildPresetVelocities(
  STAR_COUNT: number,
  preset: ShellPreset,
  breakSpeed: number,
  starLife: number,
  random: () => number,
) {
  const v = new Float32Array(STAR_COUNT * 3);
  const l = new Float32Array(STAR_COUNT);
  const tp = new Float32Array(STAR_COUNT);
  const sparkle = new Float32Array(STAR_COUNT);
  // Map FWsim Speed (units ≈ 0.5..1.0 m/s in their physics) onto our break-speed
  // scale so every preset stays visually proportional to caliber.
  const speedScale = breakSpeed * Math.max(0.4, preset.speedMS);
  const sigma = Math.max(0, preset.sigmaRad);
  const lifeAvg = (preset.lifeMin + preset.lifeMax) * 0.5;
  const lifeSpread = (preset.lifeMax - preset.lifeMin) * 0.5;

  for (let i = 0; i < STAR_COUNT; i++) {
    tp[i] = random() * Math.PI * 2;
    sparkle[i] = random() * 999 + i;
    let vx = 0, vy = 0, vz = 0;
    let life = (lifeAvg + (random() * 2 - 1) * lifeSpread) / Math.max(0.6, lifeAvg) * starLife;

    switch (preset.geometry) {
      case 'ring': {
        // Saturn-ring: 70% equatorial ring + 30% inner spherical core.
        // Double-ring: split equatorial into 2 rings rotated ~35° around X.
        const isDouble = preset.id === 'double-ring';
        const isSaturn = preset.id === 'saturn-ring';
        const ringFrac = isSaturn ? 0.7 : 1.0;
        const isRingStar = (i / STAR_COUNT) < ringFrac;
        if (isRingStar) {
          const ringIdx = isDouble ? (i % 2) : 0;
          const tilt = isDouble ? (ringIdx === 0 ? -0.31 : 0.31) : 0;
          const angle = (i / Math.max(1, Math.round(STAR_COUNT * ringFrac))) * Math.PI * 2;
          const jitter = (random() - 0.5) * (sigma + 0.04);
          const cs = Math.cos(angle + jitter);
          const sn = Math.sin(angle + jitter);
          const spd = speedScale * (0.92 + random() * 0.08);
          vx = cs * spd;
          vy = sn * Math.sin(tilt) * spd + (random() - 0.5) * spd * 0.04;
          vz = sn * Math.cos(tilt) * spd;
        } else {
          // Saturn core: small spherical burst
          const theta = random() * Math.PI * 2;
          const phi = Math.acos(2 * random() - 1);
          const spd = speedScale * 0.55 * (0.6 + random() * 0.4);
          vx = Math.sin(phi) * Math.cos(theta) * spd;
          vy = Math.cos(phi) * spd;
          vz = Math.sin(phi) * Math.sin(theta) * spd;
        }
        break;
      }
      case 'heart': {
        // Heart curve in the X-Y plane (camera-facing).
        const t_h = (i / STAR_COUNT) * Math.PI * 2 + (random() - 0.5) * sigma;
        const hx = 16 * Math.pow(Math.sin(t_h), 3);
        const hy = 13 * Math.cos(t_h) - 5 * Math.cos(2 * t_h) - 2 * Math.cos(3 * t_h) - Math.cos(4 * t_h);
        const scale_h = speedScale * 0.055;
        vx = hx * scale_h + (random() - 0.5) * speedScale * 0.05;
        vy = hy * scale_h + (random() - 0.5) * speedScale * 0.05;
        vz = (random() - 0.5) * speedScale * 0.06;
        break;
      }
      case 'custom-shape': {
        // Smiley: two eyes (top-left + top-right discs) + a smile arc (lower).
        const seg = i % 5;
        const r = (random() - 0.5) * 0.18;
        const radius = speedScale * 0.95;
        if (seg === 0 || seg === 1) {
          // Eyes — small filled discs at top
          const eyeX = (seg === 0 ? -0.45 : 0.45) * radius;
          const eyeY = 0.55 * radius;
          const er = (random() * 0.18 + 0.04) * radius;
          const ang = random() * Math.PI * 2;
          vx = eyeX + Math.cos(ang) * er;
          vy = eyeY + Math.sin(ang) * er;
        } else {
          // Smile arc — open downward, ±60°
          const a = -Math.PI / 6 - (random() * (Math.PI * 2 / 3));
          const sr = (0.7 + random() * 0.05) * radius;
          vx = Math.cos(a) * sr + r;
          vy = Math.sin(a) * sr - 0.05 * radius;
        }
        vz = (random() - 0.5) * speedScale * 0.08;
        break;
      }
      case 'hemisphere': {
        // Half-Half: upper hemisphere split by sign of vx so the
        // color loop can paint primary on +X / secondary on −X.
        const half = i < STAR_COUNT / 2 ? 1 : -1;
        const theta = random() * Math.PI - Math.PI / 2; // -π/2..π/2
        const phi = Math.acos(random()); // 0..π/2 (upper)
        const sx = Math.sin(phi) * Math.cos(theta) * half;
        const sy = Math.cos(phi);
        const sz = Math.sin(phi) * Math.sin(theta);
        const spd = speedScale * (0.85 + random() * 0.15);
        vx = sx * spd + sigma * (random() - 0.5);
        vy = sy * spd * 0.95 + 0.4;
        vz = sz * spd + sigma * (random() - 0.5);
        break;
      }
      case 'inverted-hemisphere': {
        // Bow-Tie / Jellyfish: downward / outward inverted hemisphere.
        const theta = random() * Math.PI * 2;
        const phi = Math.acos(random()); // upper, then flip
        const isBow = preset.id === 'bow-tie';
        const sx = Math.sin(phi) * Math.cos(theta);
        const sy = -Math.cos(phi); // inverted
        const sz = Math.sin(phi) * Math.sin(theta);
        const spd = speedScale * (0.9 + random() * 0.1);
        if (isBow) {
          // Bow-tie: tighten azimuth to ±25° around two opposing axes.
          const lobe = (i % 2) === 0 ? 0 : Math.PI;
          const tightTheta = lobe + (random() - 0.5) * 0.45;
          vx = Math.cos(tightTheta) * spd * 0.95;
          vy = -Math.abs(Math.sin(phi)) * spd * 0.55;
          vz = Math.sin(tightTheta) * spd * 0.18 + (random() - 0.5) * 0.2;
        } else {
          vx = sx * spd; vy = sy * spd; vz = sz * spd;
        }
        break;
      }
      case 'sphere':
      default: {
        // cluster-diadem (invisible body) and any unspecified geometry
        const theta = random() * Math.PI * 2;
        const phi = Math.acos(2 * random() - 1);
        const spd = speedScale * (0.85 + random() * 0.15);
        vx = Math.sin(phi) * Math.cos(theta) * spd + sigma * (random() - 0.5);
        vy = Math.cos(phi) * spd;
        vz = Math.sin(phi) * Math.sin(theta) * spd + sigma * (random() - 0.5);
        break;
      }
    }

    v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
    l[i] = Math.max(0.2, life);
  }
  return { velocities: v, lifetimes: l, twinklePhases: tp, sparkleSeeds: sparkle };
}

// ═══════════════════════════════════════════════════════════════════════
// AscentFlash — rev6 AscentEffect renderer (cluster-diadem golden
// expanding cone). Deterministic, no per-frame allocations.
// ═══════════════════════════════════════════════════════════════════════
function AscentFlash({ progress, colorHex, width, lifeS, caliber }: {
  progress: number; colorHex: string; width: number; lifeS: number; caliber: number;
}) {
  // Visible during the first slice of the burst; fades out over `lifeS` (preset).
  const burstWindow = Math.max(0.04, Math.min(0.35, lifeS * 0.6));
  if (progress > burstWindow) return null;
  const t = progress / burstWindow; // 0..1
  const ease = 1 - Math.pow(1 - t, 3);
  const radius = (0.8 + caliber * 0.35) * width * (0.4 + ease * 1.3);
  const opacity = 0.85 * Math.pow(1 - t, 1.6);
  return (
    <group>
      {/* Halo sphere */}
      <mesh renderOrder={101}>
        <sphereGeometry args={[radius, 14, 14]} />
        <meshBasicMaterial color={colorHex} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={true} />
      </mesh>
      {/* Bright core */}
      <mesh renderOrder={102}>
        <sphereGeometry args={[radius * 0.45, 10, 10]} />
        <meshBasicMaterial color="#FFEFCB" transparent opacity={Math.min(1, opacity * 1.8)} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={true} />
      </mesh>
    </group>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// FireworkBurst — Niagara-inspired GPU particle system
// ═══════════════════════════════════════════════════════════════════════
export const FireworkBurst = React.forwardRef<THREE.Group, {
  position: [number, number, number]; color: string; progress: number; 
  caliber?: number; pattern?: string;
  angleOffset?: number; trailType?: string; noTrail?: boolean;
  secondaryColor?: string; colorTransition?: string;
  hasPistil?: boolean; pistilColor?: string;
  previewKey?: string;
  presetId?: string;
  niagaraProfile?: {
    starCount: number; lifetime: number; velocity: number;
    drag: number; gravityScale: number; sparkleRate: number;
    glowIntensity: number; fadeProfile: 'linear' | 'exponential' | 'ember';
  };
}>(function FireworkBurst({ 
  position, color, progress, caliber = 4, pattern = 'peony',
  angleOffset = 0, trailType, noTrail, secondaryColor, colorTransition,
  hasPistil, pistilColor, niagaraProfile, presetId, previewKey = pattern,
}, _ref) {
  const pointsRef = useRef<THREE.Points>(null);
  const trailRef = useRef<THREE.LineSegments>(null);
  const pistilRef = useRef<THREE.Points>(null);
  const crossetteSplitRef = useRef<Set<number>>(new Set());
  useEffect(() => { crossetteSplitRef.current.clear(); }, [pattern, color]);
  
  const lod = useLOD(position);
  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  const { particleDensity, hdrMultiplier, effectBrightness, gpuParticlePhysics, frustumCullingBursts } = useSceneStore(st => st.settings);

  // ── Finale shell-preset (rev6 geometries) ──────────────────────────
  const shellPreset = useMemo<ShellPreset | undefined>(
    () => (presetId ? FINALE_SHELL_PRESETS[presetId] : undefined),
    [presetId],
  );
  const isClusterDiadem = shellPreset?.id === 'cluster-diadem';

  const STAR_COUNT = useMemo(() => {
    const densityScale = THREE.MathUtils.clamp(particleDensity, 0.5, 2.0);
    const cap = isMobileViewport ? 200 : 420;
    if (shellPreset) {
      // Honour the preset's authored star count; ensure a minimum so even
      // ultra-low presets (jellyfish=6) still read on screen.
      const min = shellPreset.geometry === 'sphere' ? 16 : 28;
      const scaled = Math.round(shellPreset.count * lod.particleMultiplier * densityScale * 1.4);
      return Math.max(min, Math.min(cap, scaled));
    }
    const baseCount = (60 + caliber * caliber * 10) * lod.particleMultiplier * densityScale;
    const cap2 = isMobileViewport ? 120 : 320;
    return Math.max(24, Math.min(cap2, Math.round(baseCount)));
  }, [caliber, lod.particleMultiplier, isMobileViewport, particleDensity, shellPreset]);
  const TRAIL_LENGTH = useMemo(() => {
    const trailCap = isMobileViewport ? 3 : 6;
    const densityTrail = particleDensity >= 1 ? 1 : 0.8;
    return Math.max(2, Math.min(trailCap, Math.floor((4 + caliber * 0.8) * lod.trailLength * densityTrail)));
  }, [caliber, lod.trailLength, isMobileViewport, particleDensity]);
  
  const breakSpeed = useMemo(() => getBreakSpeed(caliber), [caliber]);
  const burstCfg = useMemo(() => getBurstConfig((pattern || 'peony') as BurstPattern), [pattern]);
  const gravityMult = burstCfg?.gravityMult ?? 1.0;
  const tailFactor = burstCfg?.tailFactor ?? 1.0;
  
  const starLife = useMemo(() => {
    const baseLife = caliber <= 3 ? 1.6 : caliber <= 4 ? 2.2 : caliber <= 5 ? 2.8
      : caliber <= 6 ? 3.5 : caliber <= 8 ? 4.5 : caliber <= 10 ? 6.0 : 7.5;
    if (shellPreset) {
      // Use the preset's own MaximumLifetime; tail/decay margin handled outside.
      return Math.max(0.6, shellPreset.lifeMax);
    }
    if (pattern === 'willow' || pattern === 'kamuro') return baseLife * 3.0;
    if (pattern === 'palm' || pattern === 'brocade') return baseLife * 1.6;
    if (pattern === 'chrysanthemum') return baseLife * 1.2;
    if (pattern === 'salute') return baseLife * 0.45;
    if (pattern === 'dahlia') return baseLife * 0.35;
    if (pattern === 'dragon_egg') return baseLife * 1.8;
    if (pattern === 'multi_break') return baseLife * 1.4;
    if (pattern === 'time_rain') return baseLife * 4.0;
    if (pattern === 'falling_leaves') return baseLife * 2.6; // behavior map lifeMul=2.6
    if (pattern === 'glitter') return baseLife * 2.5;
    if (pattern === 'horsetail') return baseLife * 3.5;
    if (pattern === 'brocade_crown') return baseLife * 1.8;
    if (pattern === 'saturn') return baseLife * 1.3;
    if (pattern === 'coconut_tree') return baseLife * 2.8;
    if (pattern === 'spider_web') return baseLife * 1.6;
    return baseLife;
  }, [caliber, pattern, shellPreset]);
  
  const baseColor = useMemo(() => new THREE.Color(color), [color]);
  const secondaryBaseColor = useMemo(() => secondaryColor ? new THREE.Color(secondaryColor) : null, [secondaryColor]);
  const compound = useMemo(() => hexToCompound(color), [color]);

  // Atlas-derived burst flash colour: sample blackbody temperature at tNorm=0
  // (the instant of detonation) to get the correct chemical flash colour for
  // each pattern.  Dahlia (7000K) → near blue-white; brocade (5800K) → warm
  // white; dragon_egg (4500K) → saturated golden.
  const flashColor = useMemo(() => {
    const tempK = getAtlasTempKAtTNorm(pattern || 'peony', 0.0);
    if (tempK >= 6500) return '#FFF9F6';   // blue-shifted white — Mg/Al combustion
    if (tempK >= 5000) return '#FFFDF0';   // warm white  — standard star flash
    if (tempK >= 3800) return '#FFE8C8';   // gold-white  — barium/copper flash
    return '#FFCC90';                       // orange-gold — dragon_egg / iron flash
  }, [pattern]);
  
  const { velocities, lifetimes, twinklePhases, sparkleSeeds } = useMemo(() => {
    const random = previewRandom(previewKey);
    if (shellPreset) {
      return buildPresetVelocities(STAR_COUNT, shellPreset, breakSpeed, starLife, random);
    }
    const v = new Float32Array(STAR_COUNT * 3);
    const l = new Float32Array(STAR_COUNT);
    const tp = new Float32Array(STAR_COUNT);
    const sparkle = new Float32Array(STAR_COUNT);

    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);
      let vx: number, vy: number, vz: number;
      let life = starLife * (0.6 + random() * 0.4);
      const speedVar = Math.pow(0.4 + random() * 0.6, 0.5); // was 0.7 — more uniform distribution
      tp[i] = random() * Math.PI * 2;
      sparkle[i] = random() * 999 + i;

      const sx = Math.sin(phi) * Math.cos(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.sin(theta);

      switch (pattern) {
        case 'willow':
          vx = sx * breakSpeed * 0.55 * speedVar; vy = sy * breakSpeed * 0.55 * speedVar; vz = sz * breakSpeed * 0.55 * speedVar;
          life = starLife * (1.3 + random() * 1.4); break;
        case 'palm': {
          // Palm: 6 symmetric fronds with upward bias
          const FROND_COUNT = 6;
          const frondIdx = i % FROND_COUNT;
          const frondAngle = (frondIdx / FROND_COUNT) * Math.PI * 2;
          const frondJitter = (random() - 0.5) * 2 * (6 * Math.PI / 180);
          const palmTheta = frondAngle + frondJitter;
          const palmPhi = random() * Math.PI * 0.35;
          const palmSpd = breakSpeed * (0.6 + random() * 0.4);
          vx = Math.sin(palmPhi) * Math.cos(palmTheta) * palmSpd * 0.48 * speedVar;
          vy = Math.cos(palmPhi) * palmSpd * 0.95 + breakSpeed * 0.55;
          vz = Math.sin(palmPhi) * Math.sin(palmTheta) * palmSpd * 0.48 * speedVar;
          life = starLife * (1.1 + random() * 0.6); break;
        }
        case 'chrysanthemum':
          vx = sx * breakSpeed * speedVar; vy = sy * breakSpeed * 0.93 * speedVar + breakSpeed * 0.08; vz = sz * breakSpeed * speedVar;
          life = starLife * (0.85 + random() * 0.3); break;
        case 'kamuro':
          vx = sx * breakSpeed * 0.45 * speedVar; vy = sy * breakSpeed * 0.45 * speedVar + 1.2; vz = sz * breakSpeed * 0.45 * speedVar;
          life = starLife * (1.8 + random() * 1.8); break;
        case 'ring': {
          const ringAngle = (i / STAR_COUNT) * Math.PI * 2;
          const ringJitter = (random() - 0.5) * 0.06;
          vx = Math.cos(ringAngle + ringJitter) * breakSpeed * (0.92 + random() * 0.08);
          vy = (random() - 0.5) * breakSpeed * 0.04;
          vz = Math.sin(ringAngle + ringJitter) * breakSpeed * (0.92 + random() * 0.08);
          break;
        }
        case 'salute':
          // Titanium salute: very high velocity, very short life — bright detonation flash
          vx = sx * breakSpeed * 1.9 * speedVar; vy = sy * breakSpeed * 1.8 * speedVar + 0.4; vz = sz * breakSpeed * 1.9 * speedVar;
          life = starLife * (0.25 + random() * 0.12); break;
        case 'dahlia':
          // Dahlia: HIGH velocity, short life — bright detonation flash with fewer large stars
          vx = sx * breakSpeed * 1.7 * speedVar; vy = sy * breakSpeed * 1.6 * speedVar + 0.5; vz = sz * breakSpeed * 1.7 * speedVar;
          life = starLife * (0.2 + random() * 0.1); break;
        case 'brocade':
          vx = sx * breakSpeed * 0.58 * speedVar; vy = sy * breakSpeed * 0.58 * speedVar; vz = sz * breakSpeed * 0.58 * speedVar;
          life = starLife * (1.3 + random() * 1.0); break;
        case 'crossette': {
          const arm = i % 4; const armTheta = (arm / 4) * Math.PI * 2; const armPhi = Math.PI * 0.40; const jitter = 0.08;
          vx = Math.sin(armPhi) * Math.cos(armTheta + (random() - 0.5) * jitter) * breakSpeed * 0.82;
          vy = Math.cos(armPhi + (random() - 0.5) * jitter) * breakSpeed * 0.82 + breakSpeed * 0.06;
          vz = Math.sin(armPhi) * Math.sin(armTheta + (random() - 0.5) * jitter) * breakSpeed * 0.82;
          break;
        }
        case 'heart': {
          const t_h = (i / STAR_COUNT) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t_h), 3);
          const hy = 13 * Math.cos(t_h) - 5 * Math.cos(2 * t_h) - 2 * Math.cos(3 * t_h) - Math.cos(4 * t_h);
          const scale_h = breakSpeed * 0.045;
          vx = hx * scale_h + (random() - 0.5) * 0.8;
          vy = hy * scale_h + (random() - 0.5) * 0.8;
          vz = (random() - 0.5) * breakSpeed * 0.06;
          break;
        }
        case 'multi_break': {
          // Multi-break: standard spherical, secondary bursts handled below
          vx = sx * breakSpeed * speedVar * 0.85; vy = sy * breakSpeed * speedVar * 0.85 + 0.8; vz = sz * breakSpeed * speedVar * 0.85;
          life = starLife * (0.7 + random() * 0.3);
          break;
        }
        case 'time_rain': {
          const upBias = 0.4 + random() * 0.3;
          vx = sx * breakSpeed * 0.5 * speedVar;
          vy = Math.abs(sy) * breakSpeed * 0.35 * speedVar + breakSpeed * upBias;
          vz = sz * breakSpeed * 0.5 * speedVar;
          life = starLife * (2.5 + random() * 1.5);
          break;
        }
        case 'falling_leaves': {
          // Wide spread, tumbling: each star gets a random tumble phase
          vx = sx * breakSpeed * 0.9 * speedVar;
          vy = sy * breakSpeed * 0.5 * speedVar + breakSpeed * 0.08;
          vz = sz * breakSpeed * 0.9 * speedVar;
          life = starLife * (1.5 + random() * 2.0);
          break;
        }
        case 'glitter': {
          vx = sx * breakSpeed * speedVar * 0.9;
          vy = sy * breakSpeed * speedVar * 0.9 + 0.5;
          vz = sz * breakSpeed * speedVar * 0.9;
          life = starLife * (0.8 + random() * 0.4);
          break;
        }
        case 'horsetail': {
          // Horsetail: tight upward cone, heavy charcoal stars with extreme droop
          const htPhi = random() * Math.PI * 0.25;
          const htTheta = random() * Math.PI * 2;
          vx = Math.sin(htPhi) * Math.cos(htTheta) * breakSpeed * 0.35 * speedVar;
          vy = Math.cos(htPhi) * breakSpeed * 0.7 * speedVar;
          vz = Math.sin(htPhi) * Math.sin(htTheta) * breakSpeed * 0.35 * speedVar;
          life = starLife * (2.0 + random() * 2.0);
          break;
        }
        case 'brocade_crown': {
          // Brocade crown: wide brocade with auto-pistil (pistil handled by hasPistil prop)
          vx = sx * breakSpeed * 0.55 * speedVar;
          vy = sy * breakSpeed * 0.55 * speedVar + 0.8;
          vz = sz * breakSpeed * 0.55 * speedVar;
          life = starLife * (1.4 + random() * 0.8);
          break;
        }
        case 'saturn': {
          // Saturn: 60% equatorial ring + 40% polar burst
          const isRingStar = (i / STAR_COUNT) < 0.6;
          if (isRingStar) {
            const satAngle = ((i / (STAR_COUNT * 0.6)) * Math.PI * 2) + (random() - 0.5) * 0.06;
            const satSpeed = breakSpeed * (0.88 + random() * 0.12);
            vx = Math.cos(satAngle) * satSpeed;
            vy = (random() - 0.5) * satSpeed * 0.02;
            vz = Math.sin(satAngle) * satSpeed;
          } else {
            const polPhi = random() * Math.PI * 0.3;
            vx = Math.sin(polPhi) * Math.cos(theta) * breakSpeed * 0.25 * speedVar;
            vy = Math.cos(polPhi) * breakSpeed * 0.6 * speedVar;
            vz = Math.sin(polPhi) * Math.sin(theta) * breakSpeed * 0.25 * speedVar;
          }
          break;
        }
        case 'coconut_tree': {
          // Coconut tree: very tight upward cone, heavy charcoal stars droop into "fronds"
          const ctPhi = random() * Math.PI * 0.22;
          const ctTheta = random() * Math.PI * 2;
          vx = Math.sin(ctPhi) * Math.cos(ctTheta) * breakSpeed * 0.3 * speedVar;
          vy = Math.cos(ctPhi) * breakSpeed * 0.75 * speedVar + breakSpeed * 0.3;
          vz = Math.sin(ctPhi) * Math.sin(ctTheta) * breakSpeed * 0.3 * speedVar;
          life = starLife * (1.5 + random() * 1.5);
          break;
        }
        case 'spider_web': {
          // Spider web: radial arms + concentric ring connectors
          const swArmCount = 10;
          const isArm = (i % 3) !== 2;
          if (isArm) {
            const arm = i % swArmCount;
            const armAngle = (arm / swArmCount) * Math.PI * 2;
            const jitter = (random() - 0.5) * 0.04;
            const spd = breakSpeed * (0.7 + random() * 0.3);
            vx = Math.cos(armAngle + jitter) * spd;
            vy = (random() - 0.5) * spd * 0.08 + 0.3;
            vz = Math.sin(armAngle + jitter) * spd;
          } else {
            const ringR = 0.3 + random() * 0.7;
            const ringA = random() * Math.PI * 2;
            const spd = breakSpeed * ringR;
            vx = Math.cos(ringA) * spd;
            vy = (random() - 0.5) * spd * 0.1 + 0.2;
            vz = Math.sin(ringA) * spd;
          }
          life = starLife * (0.8 + random() * 0.5);
          break;
        }
        default: {
          // Peony: 12 petal clusters with azimuthal grouping
          const PETAL_CT = 12;
          const petalIdx = i % PETAL_CT;
          const petalAngle = (petalIdx / PETAL_CT) * Math.PI * 2;
          const petalJitter = (random() - 0.5) * 2 * (8 * Math.PI / 180);
          const pTheta = petalAngle + petalJitter;
          const pPhi = Math.acos(0.3 + random() * 0.5);
          const psx = Math.sin(pPhi) * Math.cos(pTheta);
          const psy = Math.cos(pPhi);
          const psz = Math.sin(pPhi) * Math.sin(pTheta);
          vx = psx * breakSpeed * speedVar; vy = psy * breakSpeed * speedVar * 0.9 + 0.6; vz = psz * breakSpeed * speedVar; break;
        }
      }

      v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
      l[i] = life;
    }

    return { velocities: v, lifetimes: l, twinklePhases: tp, sparkleSeeds: sparkle };
  }, [STAR_COUNT, breakSpeed, starLife, pattern, shellPreset, previewKey]);

  // ── Pistil velocities (25% star count, 40% speed, inner burst) ──
  const PISTIL_COUNT = hasPistil ? Math.max(8, Math.round(STAR_COUNT * 0.25)) : 0;
  const pistilBaseColor = useMemo(() => pistilColor ? new THREE.Color(pistilColor) : new THREE.Color('#FFD700'), [pistilColor]);
  const pistilData = useMemo(() => {
    if (!PISTIL_COUNT) return null;
    const random = previewRandom(`${previewKey}/pistil`);
    const pv = new Float32Array(PISTIL_COUNT * 3);
    const pl = new Float32Array(PISTIL_COUNT);
    for (let i = 0; i < PISTIL_COUNT; i++) {
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);
      const speed = breakSpeed * 0.4 * (0.5 + random() * 0.5);
      pv[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      pv[i * 3 + 1] = Math.cos(phi) * speed;
      pv[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
      pl[i] = starLife * (0.5 + random() * 0.3);
    }
    return { velocities: pv, lifetimes: pl };
  }, [PISTIL_COUNT, breakSpeed, starLife, previewKey]);

  const pistilBuffers = useMemo(() => {
    if (!PISTIL_COUNT) return null;
    return {
      positions: new Float32Array(PISTIL_COUNT * 3),
      colors: new Float32Array(PISTIL_COUNT * 3),
      sizes: new Float32Array(PISTIL_COUNT),
      lives: new Float32Array(PISTIL_COUNT),
    };
  }, [PISTIL_COUNT]);

  // ── Crossette sub-break buffer (pre-allocated slots after main stars) ──
  const CROSSETTE_SUB_COUNT = pattern === 'crossette' ? STAR_COUNT * 4 : 0;
  const crossetteSubData = useMemo(() => {
    if (!CROSSETTE_SUB_COUNT) return null;
    return {
      velocities: new Float32Array(CROSSETTE_SUB_COUNT * 3),
      positions: new Float32Array(CROSSETTE_SUB_COUNT * 3),
      colors: new Float32Array(CROSSETTE_SUB_COUNT * 3),
      sizes: new Float32Array(CROSSETTE_SUB_COUNT),
      lives: new Float32Array(CROSSETTE_SUB_COUNT),
      activeCount: 0,
      spawnTimes: new Float32Array(CROSSETTE_SUB_COUNT),
    };
  }, [CROSSETTE_SUB_COUNT]);

  const particleBuffers = useMemo(() => {
    const trailVertCount = STAR_COUNT * TRAIL_LENGTH * 2;
    return {
      positions: new Float32Array(STAR_COUNT * 3),
      colors: new Float32Array(STAR_COUNT * 3),
      sizes: new Float32Array(STAR_COUNT),
      lives: new Float32Array(STAR_COUNT),
      // Pass 1 (r_star_stretch_v2): current per-particle velocity, updated each
      // frame in the physics loop and consumed by STAR_VERTEX_SHADER_V2 to
      // elongate the sprite along the motion direction in screen space.
      vels: new Float32Array(STAR_COUNT * 3),
      trailPos: new Float32Array(trailVertCount * 3),
      trailCol: new Float32Array(trailVertCount * 3),
      trailVertCount,
    };
  }, [STAR_COUNT, TRAIL_LENGTH]);

  const trailVertCount = particleBuffers.trailVertCount;
  const starMaterial = useMemo(() => _sharedStarMaterial(), [_starMaterialVersion]);

  useEffect(() => {
    return () => {
      if (pointsRef.current) pointsRef.current.geometry.dispose();
      if (trailRef.current) {
        trailRef.current.geometry.dispose();
        if (trailRef.current.material instanceof THREE.Material) trailRef.current.material.dispose();
      }
    };
  }, []);

  useFrame(({ camera }) => {
    if (!pointsRef.current || !trailRef.current) return;
    // Frustum culling: skip if burst center is off-screen
    // Note: updateFrustum(camera) is called once per frame in TimelineEffects
    // Zero-GC: uses pre-allocated singletons from frustumCuller module
    if (frustumCullingBursts) {
      if (!isSphereInFrustum(position[0], position[1], position[2], caliber * 30)) return;
    }

    const pos = particleBuffers.positions;
    const cols = particleBuffers.colors;
    const sizes = particleBuffers.sizes;
    const lives = particleBuffers.lives;
    const tPos = particleBuffers.trailPos;
    const tCol = particleBuffers.trailCol;
    const t = progress * (starLife * 0.88);
    const trailDt = (pattern === 'willow' || pattern === 'kamuro' || pattern === 'brocade') ? 0.020
      : pattern === 'palm' ? 0.025 : 0.035;
    const w = getWindForce('ember', position[1]);
    const time = t; // Keep shimmer and drift on the same timeline as the particles.
    const _adaptiveExposure = getAdaptiveExposure();
    
    // Reduced drag for larger calibers — heavier stars travel further
    const baseDrag = caliber <= 3 ? 0.058 : caliber <= 4 ? 0.048 : caliber <= 5 ? 0.040
      : caliber <= 6 ? 0.034 : caliber <= 8 ? 0.026 : caliber <= 10 ? 0.020 : 0.016;
    const isTrailingPattern = pattern === 'willow' || pattern === 'kamuro' || pattern === 'brocade' || pattern === 'palm' || pattern === 'horsetail' || pattern === 'brocade_crown' || pattern === 'falling_leaves'; // behavior map tail='willow-drag'
    // Pre-cache wind for trailing patterns — avoids 1600 store reads/frame
    const wTrail = isTrailingPattern ? getWindAtPosition(position[0], position[1], position[2], 'ember') : w;
    // Pattern-specific drag multiplier — heavier stars = less air resistance
    const dragMult = pattern === 'kamuro' ? 0.55 : pattern === 'willow' ? 0.55
      : pattern === 'horsetail' ? 0.40 : pattern === 'brocade' ? 0.60
      : pattern === 'brocade_crown' ? 0.55 : pattern === 'palm' ? 0.75 : 1.0;
    const dragCoeff = baseDrag * dragMult;
    
    // Larger star sizes for bigger calibers — was 0.9 for 6", now 1.4
    const baseSize = caliber <= 3 ? 0.5 : caliber <= 4 ? 0.8 : caliber <= 6 ? 1.4
      : caliber <= 8 ? 1.8 : caliber <= 10 ? 2.2 : 2.6;
    
    const dragPos = (v0: number, t: number, k: number) => {
      if (k < 0.001) return v0 * t;
      return v0 * (1 - Math.exp(-k * t)) / k;
    };

    for (let i = 0; i < STAR_COUNT; i++) {
      const vx = velocities[i * 3], vy = velocities[i * 3 + 1], vz = velocities[i * 3 + 2];
      const lt = lifetimes[i];
      const starAge = Math.min(1, t / lt);
      
      const fade = Math.max(0, 1 - starAge);
      const fadeSmooth = fade * fade * (3 - 2 * fade);
      // Exponential decay for peony/chrysanthemum — holds brightness longer then drops naturally
      const useExpFade = pattern === 'peony' || pattern === 'chrysanthemum';
      const fadeCubed = useExpFade ? Math.exp(-starAge * 3.5) : fade * fade * fade;
      
      let px: number, py: number, pz: number;
      
      if (pattern === 'time_rain') {
        // Time rain: stars rise, hang at apogee (30-60% life), then rain down sharply
        const hangStart = 0.25;
        const hangEnd = 0.55;
        const rainPhase = Math.max(0, (starAge - hangEnd) / (1 - hangEnd));
        
        // Fixed hangT: time at which this star reaches apogee (fraction of its total flight)
        const hangT = hangStart * starLife * 0.88;
        const hangPx = dragPos(vx, hangT, dragCoeff) + w[0] * hangT * hangT * 0.3;
        const hangPy = dragPos(vy, hangT, dragCoeff) + 0.5 * GRAVITY * 0.15 * hangT * hangT;
        const hangPz = dragPos(vz, hangT, dragCoeff) + w[2] * hangT * hangT * 0.3;
        
        if (starAge < hangStart) {
          // Rising phase — normal ballistics
          px = dragPos(vx, t, dragCoeff) + w[0] * t * t * 0.3;
          py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * 0.15 * t * t;
          pz = dragPos(vz, t, dragCoeff) + w[2] * t * t * 0.3;
        } else if (starAge < hangEnd) {
          // Hanging phase — tight vertical columns with minimal lateral drift
          const driftT = (starAge - hangStart) / (hangEnd - hangStart);
          // Column grouping: stars sharing same column index drift together
          const columnIdx = sparkleSeeds[i] % 8;
          const columnScatter = ((columnIdx % 8) - 4) * 0.001;
          px = hangPx + w[0] * driftT * 0.6 + Math.sin(time * 0.3 + columnIdx) * 0.03 + columnScatter * driftT;
          py = hangPy - driftT * 0.35;
          pz = hangPz + w[2] * driftT * 0.6 + Math.cos(time * 0.25 + columnIdx) * 0.02 + columnScatter * driftT * 0.7;
        } else {
          // Rain phase — sharp vertical descent with 2.5x gravity, minimal horizontal movement
          const rainT = rainPhase * 4.0;
          const columnIdx = sparkleSeeds[i] % 8;
          const columnScatter = ((columnIdx % 8) - 4) * 0.001;
          px = hangPx + w[0] * 0.6 + columnScatter + w[0] * rainT * 0.08;
          py = hangPy - 0.35 + 0.5 * GRAVITY * 2.5 * rainT * rainT;
          pz = hangPz + w[2] * 0.6 + columnScatter * 0.7 + w[2] * rainT * 0.08;
        }
      } else if (pattern === 'falling_leaves') {
        // Falling leaves — behavior map: gravity=4.5 m/s², drag=0.65, swirl rpm=22.
        // rpm=22 → 22/60 ≈ 0.367 Hz tumble cycle; range 0.33–0.65 Hz (20–40 rpm).
        const LEAF_DRAG = 0.65; // behavior map motion.drag
        const tumbleFreq = 0.33 + (sparkleSeeds[i] % 5) * 0.065; // ~0.33–0.59 Hz
        const tumbleAmp = 0.6 + (sparkleSeeds[i] % 7) * 0.12;
        const basePx = dragPos(vx, t, LEAF_DRAG);
        const basePy = dragPos(vy, t, LEAF_DRAG) + 0.5 * GRAVITY * (4.5 / 9.81) * t * t; // effective gravity=4.5 m/s²
        const basePz = dragPos(vz, t, LEAF_DRAG);
        const tumblePhase = twinklePhases[i];
        // Multi-axis tumble: primary lateral + secondary vertical wobble + perpendicular sway
        const tumbleScale = starAge * (1 + starAge); // amplifies as leaf slows
        px = basePx + Math.sin(time * tumbleFreq + tumblePhase) * tumbleAmp * tumbleScale + w[0] * t * t * 0.5;
        py = basePy + Math.cos(time * tumbleFreq * 1.3 + tumblePhase) * tumbleAmp * 0.45 * tumbleScale;
        pz = basePz + Math.cos(time * tumbleFreq * 0.8 + tumblePhase + 2.1) * tumbleAmp * tumbleScale + w[2] * t * t * 0.5;
      } else if (pattern === 'glitter') {
        // Glitter: normal ballistics with stochastic flash scatter
        px = dragPos(vx, t, dragCoeff) + w[0] * t * t * 0.3;
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * gravityMult * t * t;
        pz = dragPos(vz, t, dragCoeff) + w[2] * t * t * 0.3;
    } else if (pattern === 'willow') {
        // Willow: normal ballistics but progressive gravity increase in last 40% for droop
        const willowGravMult = starAge > 0.6 
          ? gravityMult * (1 + (starAge - 0.6) / 0.4 * 3.5) // ramp to 4.5x gravity
          : gravityMult * 0.7; // lighter gravity early for wide spread
        px = dragPos(vx, t, dragCoeff * 0.85) + w[0] * t * t * 0.4; // less drag horizontally
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * willowGravMult * t * t;
        pz = dragPos(vz, t, dragCoeff * 0.85) + w[2] * t * t * 0.4;
      } else if (pattern === 'horsetail') {
        // Horsetail: heavy charcoal stars with aggressive progressive droop (heavier than willow)
        const htGravMult = starAge < 0.5
          ? gravityMult * 1.2
          : gravityMult * (1.2 + (starAge - 0.5) / 0.5 * 5.5); // ramp to 6.7x (charcoal heavier than willow 4.5x)
        px = dragPos(vx, t, dragCoeff * 0.55) + w[0] * t * t * 0.5; // less horiz drag = charcoal weight dominates
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * htGravMult * t * t;
        pz = dragPos(vz, t, dragCoeff * 0.55) + w[2] * t * t * 0.5;
      } else if (pattern === 'coconut_tree') {
        // Coconut tree: 3-phase — ascent, frond spread, heavy droop
        let cocoGravMult: number;
        let cocoDragH: number;
        const frondSeed = sparkleSeeds[i];
        if (starAge < 0.3) {
          // Ascent: low gravity, low drag — stars climb fast
          cocoGravMult = gravityMult * 0.4;
          cocoDragH = dragCoeff * 0.5;
        } else if (starAge < 0.6) {
          // Frond spread: moderate gravity, sinusoidal lateral sway
          cocoGravMult = gravityMult * 1.5;
          cocoDragH = dragCoeff * 0.8;
        } else {
          // Droop: heavy gravity, near-zero horizontal drag — fronds fall
          cocoGravMult = gravityMult * 5.0;
          cocoDragH = dragCoeff * 0.15;
        }
        px = dragPos(vx, t, cocoDragH) + w[0] * t * t * 0.3;
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * cocoGravMult * t * t;
        pz = dragPos(vz, t, cocoDragH) + w[2] * t * t * 0.3;
        // Frond lateral sway during spread phase
        if (starAge >= 0.3 && starAge < 0.6) {
          const frondPhase = (frondSeed % 100) / 100 * Math.PI * 2;
          const frondAmp = 0.8 + (frondSeed % 50) / 50 * 0.6;
          const spreadProgress = (starAge - 0.3) / 0.3;
          px += Math.sin(time * 2.5 + frondPhase) * frondAmp * spreadProgress;
          pz += Math.cos(time * 2.5 + frondPhase + 1.5) * frondAmp * spreadProgress;
        }
      } else if (pattern === 'kamuro') {
        // Kamuro: heavy metal-coated stars — progressive gravity buildup for golden cascade
        const kamGravMult = starAge < 0.4
          ? gravityMult * 0.8
          : gravityMult * (0.8 + (starAge - 0.4) / 0.6 * 2.7); // peaks at 3.5x
        px = dragPos(vx, t, dragCoeff * 0.7) + w[0] * t * t * 0.4;
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * kamGravMult * t * t;
        pz = dragPos(vz, t, dragCoeff * 0.7) + w[2] * t * t * 0.4;
      } else if (pattern === 'saturn') {
        // Saturn: 60 % of stars form the equatorial ring (i / STAR_COUNT < 0.6).
        // Ring stars have near-zero vertical gravity — they coast tangentially in
        // the equatorial plane, producing the characteristic flat-ring silhouette.
        // Polar stars (remaining 40 %) burst normally with gravityMult = 0.8.
        const isRingStar = (i / STAR_COUNT) < 0.6;
        const satGravMult = isRingStar
          ? gravityMult * 0.28                      // ring: almost weightless radially
          : gravityMult;                             // polar: normal descent
        const satDragH = isRingStar
          ? dragCoeff * 0.60                         // ring: less horizontal drag
          : dragCoeff;
        const satWindBias = isRingStar ? 0.08 : 0.3;
        px = dragPos(vx, t, satDragH)   + w[0] * t * t * satWindBias;
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * satGravMult * t * t;
        pz = dragPos(vz, t, satDragH)   + w[2] * t * t * satWindBias;
      } else if (pattern === 'dragon_egg') {
        // Dragon egg: Bi₂O₃/Mg pellets — heavy stars with strong initial buoyancy
        // (tight initial burst, then sharp gravity-driven droop at ~55% life as fuel exhausts)
        const deGravMult = starAge < 0.55
          ? gravityMult * 0.85                                          // early: moderate gravity
          : gravityMult * (0.85 + (starAge - 0.55) / 0.45 * 2.15);   // late: ramp to ~3x
        // Micro-oscillation: Bi₂O₃ stars have ~15 Hz strobe burn — add sub-pixel jitter
        // that matches the strobeFlicker twinkle frequency visually
        const eggJitterX = Math.sin(time * 94.2 + sparkleSeeds[i] * 4.1) * 0.012 * (1 - starAge);
        const eggJitterZ = Math.cos(time * 94.2 + sparkleSeeds[i] * 2.7) * 0.012 * (1 - starAge);
        px = dragPos(vx, t, dragCoeff * 0.9) + w[0] * t * t * 0.3 + eggJitterX;
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * deGravMult * t * t;
        pz = dragPos(vz, t, dragCoeff * 0.9) + w[2] * t * t * 0.3 + eggJitterZ;
      } else if (pattern === 'strobe') {
        // Strobe: potassium perchlorate + aluminium — ultra-low-drag, near-weightless stars
        // (the strobe pellet maintains altitude during each flash cycle)
        // gravityMult for strobe = 0.1 from BURST_CONFIGS
        const strobeGravMult = starAge < 0.3
          ? gravityMult * 0.08    // flash: essentially weightless at peak temperature
          : THREE.MathUtils.lerp(gravityMult * 0.08, gravityMult * 0.25, (starAge - 0.3) / 0.7);
        px = dragPos(vx, t, dragCoeff * 0.5) + w[0] * t * t * 0.15;
        py = dragPos(vy, t, dragCoeff * 0.5) + 0.5 * GRAVITY * strobeGravMult * t * t;
        pz = dragPos(vz, t, dragCoeff * 0.5) + w[2] * t * t * 0.15;
      } else {
        px = dragPos(vx, t, dragCoeff) + w[0] * t * t * 0.3;
        py = dragPos(vy, t, dragCoeff) + 0.5 * GRAVITY * gravityMult * t * t;
        pz = dragPos(vz, t, dragCoeff) + w[2] * t * t * 0.3;
      }
      pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz;

      // Pass 1 (r_star_stretch_v2): analytical current velocity for shader
      // stretch attribute. Drag uses generic dragCoeff (pattern-specific
      // tweaks won't dramatically change visual direction); gravity adds
      // downward component over time. Cheap — 3 mul/add per star.
      const _decay = Math.exp(-dragCoeff * t);
      particleBuffers.vels[i * 3]     = vx * _decay;
      particleBuffers.vels[i * 3 + 1] = vy * _decay - GRAVITY * gravityMult * t;
      particleBuffers.vels[i * 3 + 2] = vz * _decay;

      const flashIntensity = Math.max(0, 1 - starAge * 20);
      const emberPhase = Math.max(0, (starAge - 0.45) / 0.55);
      
      const lifeRatio = 1 - starAge;
      const adaptiveScale = THREE.MathUtils.clamp(_adaptiveExposure / 1.2, 0.45, 1.35);
      // Apply combustion heat HDR boost per compound (Al=1.0, Fe=0.22, etc.)
      const compoundHdr = getCombustionHdrBoost(String(compound));
      const hdrScale = THREE.MathUtils.clamp((hdrMultiplier / 3.5) * adaptiveScale * (0.7 + compoundHdr * 0.6), 0.6, 2.8);
      const chemColor = thermalColor(compound, lifeRatio, hdrScale);
      const chemR = chemColor.r, chemG = chemColor.g, chemB = chemColor.b;
      
      let twinkle: number;
      const compoundStr = String(compound);
      const isMagnaliumOrDragonEgg = compoundStr.includes('magnalium') || pattern === 'dragon_egg';
      
      if (pattern === 'glitter') {
        // Glitter: delayed stochastic flashes — each star ignites at a random time
        // Per-star random flash interval and brightness for cascade effect
        const igniteTime = 0.25 + (sparkleSeeds[i] % 100) / 180; // 25-80% of life
        const flashInterval = 0.08 + (sparkleSeeds[i] % 50) / 500; // 80-180ms per star
        const flashWindow = 0.04 + (sparkleSeeds[i] % 30) / 1000; // 40-70ms flash width
        const flashBrightness = 1.8 + (sparkleSeeds[i] % 40) / 40; // 1.8-2.8x
        const timeSinceIgnite = starAge - igniteTime;
        const flashPhase = timeSinceIgnite > 0 ? timeSinceIgnite % flashInterval : -1;
        if (timeSinceIgnite > 0 && flashPhase >= 0 && flashPhase < flashWindow) {
          twinkle = flashBrightness; // bright flash — varies per star
        } else if (timeSinceIgnite > 0) {
          twinkle = 0.1; // dim between flashes — smoldering
        } else {
          twinkle = 0.5; // pre-ignition: subdued glow
        }
      } else if (isMagnaliumOrDragonEgg) {
        // Dragon eggs: "oscillatory burning much more vigorous than strobe mix" — Chemistry of Pyrotechnics
        // Lead/bismuth oxide + magnalium = ~15Hz violent oscillation (vs 10Hz standard strobe)
        const isDragonEgg = pattern === 'dragon_egg';
        const smolder = isDragonEgg ? 0.04 : 0.06;
        const burn = isDragonEgg ? 0.025 : 0.04;
        twinkle = strobeFlicker(sparkleSeeds[i], time, smolder, burn) * (isDragonEgg ? 1.3 : 1.0);
      } else if (pattern === 'strobe') {
        // Strobe: KClO₄/Al — hard on/off at ~10 Hz.
        // burn phase ≈ 25 ms (bright), smolder ≈ 75 ms (near-dark).
        // strobeFlicker(seed, t, smolderSec, burnSec) — smolderSec is the dark phase.
        twinkle = strobeFlicker(sparkleSeeds[i], time, 0.075, 0.025) * 1.55;
      } else if (pattern === 'falling_leaves') {
        // Tumbling leaf: brightness oscillates with the tumble rotation axis.
        // As the flat leaf face turns toward/away from viewer the apparent area changes.
        const tumbleFreq = 1.8 + (sparkleSeeds[i] % 5) * 0.6;
        const faceFactor = 0.35 + 0.65 * Math.abs(Math.sin(time * tumbleFreq + twinklePhases[i]));
        twinkle = faceFactor * (0.75 + (sparkleSeeds[i] % 30) / 120);
      } else if (isTrailingPattern) {
        // Nishiki detection: kamuro + gold-like base color → high-freq aluminum shimmer
        const isNishiki = pattern === 'kamuro' && baseColor.r > 0.85 && baseColor.g > 0.7 && baseColor.b < 0.4;
        if (isNishiki) {
          // 25Hz shimmer overlay modeling aluminum/charcoal combustion oscillation
          const shimmer = Math.sin(time * 50 + sparkleSeeds[i] * 3.7) * 0.15;
          twinkle = temporalFlicker(sparkleSeeds[i], time, 0.70, 0.30, 0.12) + shimmer;
        } else if (pattern === 'brocade' || pattern === 'brocade_crown') {
          // Brocade: Bi/Ti crackle trails cause irregular high-frequency pops.
          // Baseline slow shimmer + stochastic crackle pop overlay.
          const baseShimmer = temporalFlicker(sparkleSeeds[i], time, 0.80, 0.16, 0.08);
          // Crackle overlay: random 2-8 Hz pops modeled as narrow exponential pulses
          const cracklePeriod = 0.12 + (sparkleSeeds[i] % 40) / 400;   // 120–220ms
          const cracklePhase  = (time + sparkleSeeds[i] * 0.019) % cracklePeriod;
          const cracklePop    = cracklePhase < 0.018
            ? Math.exp(-cracklePhase / 0.006) * 0.55
            : 0;
          twinkle = baseShimmer + cracklePop;
        } else {
          twinkle = temporalFlicker(sparkleSeeds[i], time, 0.82, 0.15, 0.10);
        }
      } else {
        // Chemical-compound-specific flicker params
        const fp = getFlickerParams(compoundStr);
        twinkle = temporalFlicker(sparkleSeeds[i], time, fp.base, fp.amplitude, fp.popStrength);

        // ── Discrete blink pattern for non-trailing patterns ──
        const blinkVal = Math.sin(time * 18.0 + twinklePhases[i] * 6.28);
        if (pattern === 'crossette') {
          twinkle *= blinkVal > 0.0 ? 1.0 : 0.08; // 50% duty, strong blink
        } else if (pattern === 'peony' || pattern === 'chrysanthemum') {
          twinkle *= blinkVal > -0.4 ? 1.0 : 0.35; // 70% duty, subtle
        } else if (pattern === 'heart') {
          twinkle *= blinkVal > -0.6 ? 1.0 : 0.5; // 80% duty, gentle
        } else if (pattern === 'saturn') {
          // Ring stars: gentle slow pulse (visible gas-dynamic oscillation of the ring)
          twinkle *= 0.85 + Math.sin(time * 4.5 + twinklePhases[i] * 3.14) * 0.15;
        }
      }
      
      const userFade = 1 - starAge;
      
      let blendR = baseColor.r, blendG = baseColor.g, blendB = baseColor.b;
      // Half-Half preset: paint the +X hemisphere with primary, the −X with secondary.
      if (shellPreset?.id === 'half-half' && secondaryBaseColor && i >= STAR_COUNT / 2) {
        blendR = secondaryBaseColor.r; blendG = secondaryBaseColor.g; blendB = secondaryBaseColor.b;
      } else if (secondaryBaseColor && colorTransition) {
        if (colorTransition === 'to') {
          blendR = THREE.MathUtils.lerp(baseColor.r, secondaryBaseColor.r, starAge);
          blendG = THREE.MathUtils.lerp(baseColor.g, secondaryBaseColor.g, starAge);
          blendB = THREE.MathUtils.lerp(baseColor.b, secondaryBaseColor.b, starAge);
        } else if (colorTransition === 'changing') {
          const pingPong = Math.sin(starAge * Math.PI);
          blendR = THREE.MathUtils.lerp(baseColor.r, secondaryBaseColor.r, pingPong);
          blendG = THREE.MathUtils.lerp(baseColor.g, secondaryBaseColor.g, pingPong);
          blendB = THREE.MathUtils.lerp(baseColor.b, secondaryBaseColor.b, pingPong);
        } else if (colorTransition === 'alternating') {
          if (i % 2 === 1) {
            blendR = secondaryBaseColor.r; blendG = secondaryBaseColor.g; blendB = secondaryBaseColor.b;
          }
        }
      }
      // Cluster-Diadem: FWsim "Invisible" body — suppress the spherical
      // placeholder so only the AscentEffect cone reads on screen.
      if (isClusterDiadem) {
        blendR = 0; blendG = 0; blendB = 0;
      }
      
      const r = isClusterDiadem ? 0 : THREE.MathUtils.lerp(blendR * userFade, chemR, 0.7);
      const g = isClusterDiadem ? 0 : THREE.MathUtils.lerp(blendG * userFade, chemG, 0.7);
      const b = isClusterDiadem ? 0 : THREE.MathUtils.lerp(blendB * userFade, chemB, 0.7);
      const brightnessScale = THREE.MathUtils.clamp(effectBrightness, 0.6, 1.8);
      
      const niagaraGlow = niagaraProfile ? niagaraProfile.glowIntensity / 2.0 : 1.0;
      
      // ── Height extinction: stars dim as they reach max travel distance for this caliber ──
      const dist = Math.sqrt(px * px + py * py + pz * pz);
      const maxRadius = breakSpeed * starLife * 0.4;
      const extinctionT = maxRadius > 0 ? THREE.MathUtils.clamp((dist / maxRadius - 0.7) / 0.3, 0, 1) : 0;
      const heightExtinction = 1 - extinctionT;
      
      const [safeR, safeG, safeB] = clampNiagaraHDR(
        r * twinkle * brightnessScale * niagaraGlow * heightExtinction,
        g * twinkle * brightnessScale * niagaraGlow * heightExtinction,
        b * twinkle * brightnessScale * niagaraGlow * heightExtinction
      );

      cols[i * 3] = safeR; cols[i * 3 + 1] = safeG; cols[i * 3 + 2] = safeB;
      
      // Size-over-life:  fast expansion at ignition (PSF grows as star burns out),
      // broad plateau through peak luminance, then a gentle shrink + final extinguish.
      // Uses a smooth quartic for the shrink tail so very old stars don't "pop" off.
      const sizeOverLife = starAge < 0.04
        ? 0.5 + starAge * 14.0                                  // rapid flash expansion
        : starAge < 0.50
          ? 1.06 - starAge * 0.12                               // slow plateau sag
          : Math.max(0.08, Math.pow(1.0 - (starAge - 0.50) / 0.50, 2.0) * 0.85 + 0.08);
      sizes[i] = baseSize * Math.max(0.08, sizeOverLife) * (1 + flashIntensity * 0.9);
      lives[i] = starAge;

      for (let s = 0; s < TRAIL_LENGTH; s++) {
        const t0 = Math.max(0, t - s * trailDt);
        const t1 = Math.max(0, t - (s + 1) * trailDt);
        const base2 = (i * TRAIL_LENGTH + s) * 6;
        
        // Compute per-segment gravity multiplier for droop patterns
        const segAge0 = lt > 0 ? Math.min(1, t0 / lt) : 0;
        const segAge1 = lt > 0 ? Math.min(1, t1 / lt) : 0;
        let trailGrav0 = gravityMult;
        let trailGrav1 = gravityMult;
        let trailDragH0 = dragCoeff;
        let trailDragH1 = dragCoeff;
        let trailDragV0 = dragCoeff; // vertical drag — overrideable per pattern
        let trailDragV1 = dragCoeff;
        
        if (pattern === 'horsetail') {
          trailGrav0 = segAge0 < 0.5 ? gravityMult * 1.2 : gravityMult * (1.2 + (segAge0 - 0.5) / 0.5 * 5.5);
          trailGrav1 = segAge1 < 0.5 ? gravityMult * 1.2 : gravityMult * (1.2 + (segAge1 - 0.5) / 0.5 * 5.5);
          trailDragH0 = dragCoeff * 0.55;
          trailDragH1 = dragCoeff * 0.55;
        } else if (pattern === 'coconut_tree') {
          trailGrav0 = segAge0 < 0.3 ? gravityMult * 0.4 : segAge0 < 0.6 ? gravityMult * 1.5 : gravityMult * 5.0;
          trailGrav1 = segAge1 < 0.3 ? gravityMult * 0.4 : segAge1 < 0.6 ? gravityMult * 1.5 : gravityMult * 5.0;
          trailDragH0 = segAge0 < 0.3 ? dragCoeff * 0.5 : segAge0 < 0.6 ? dragCoeff * 0.8 : dragCoeff * 0.15;
          trailDragH1 = segAge1 < 0.3 ? dragCoeff * 0.5 : segAge1 < 0.6 ? dragCoeff * 0.8 : dragCoeff * 0.15;
        } else if (pattern === 'willow') {
          trailGrav0 = segAge0 > 0.6 ? gravityMult * (1 + (segAge0 - 0.6) / 0.4 * 3.5) : gravityMult * 0.7;
          trailGrav1 = segAge1 > 0.6 ? gravityMult * (1 + (segAge1 - 0.6) / 0.4 * 3.5) : gravityMult * 0.7;
          trailDragH0 = dragCoeff * 0.85;
          trailDragH1 = dragCoeff * 0.85;
        } else if (pattern === 'time_rain') {
          const hangStart = 0.25;
          const hangEnd = 0.55;
          trailGrav0 = segAge0 < hangStart ? gravityMult * 0.15 : segAge0 < hangEnd ? gravityMult * 0.05 : gravityMult * 2.5;
          trailGrav1 = segAge1 < hangStart ? gravityMult * 0.15 : segAge1 < hangEnd ? gravityMult * 0.05 : gravityMult * 2.5;
        } else if (pattern === 'crossette') {
          trailGrav0 = segAge0 > 0.4 ? gravityMult * 1.5 : gravityMult;
          trailGrav1 = segAge1 > 0.4 ? gravityMult * 1.5 : gravityMult;
        } else if (pattern === 'kamuro') {
          trailGrav0 = segAge0 < 0.4 ? gravityMult * 0.8 : gravityMult * (0.8 + (segAge0 - 0.4) / 0.6 * 2.7);
          trailGrav1 = segAge1 < 0.4 ? gravityMult * 0.8 : gravityMult * (0.8 + (segAge1 - 0.4) / 0.6 * 2.7);
          trailDragH0 = dragCoeff * 0.7;
          trailDragH1 = dragCoeff * 0.7;
        } else if (pattern === 'dragon_egg') {
          trailGrav0 = segAge0 < 0.55 ? gravityMult * 0.85 : gravityMult * (0.85 + (segAge0 - 0.55) / 0.45 * 2.15);
          trailGrav1 = segAge1 < 0.55 ? gravityMult * 0.85 : gravityMult * (0.85 + (segAge1 - 0.55) / 0.45 * 2.15);
          trailDragH0 = dragCoeff * 0.9;
          trailDragH1 = dragCoeff * 0.9;
        } else if (pattern === 'strobe') {
          trailGrav0 = segAge0 < 0.3 ? gravityMult * 0.08 : THREE.MathUtils.lerp(gravityMult * 0.08, gravityMult * 0.25, (segAge0 - 0.3) / 0.7);
          trailGrav1 = segAge1 < 0.3 ? gravityMult * 0.08 : THREE.MathUtils.lerp(gravityMult * 0.08, gravityMult * 0.25, (segAge1 - 0.3) / 0.7);
          trailDragH0 = dragCoeff * 0.5;
          trailDragH1 = dragCoeff * 0.5;
        } else if (pattern === 'saturn') {
          // Ring stars (first 60%) get reduced gravity to stay flat
          const isRingStar = (i / STAR_COUNT) < 0.6;
          if (isRingStar) {
            trailGrav0 = gravityMult * 0.3;
            trailGrav1 = gravityMult * 0.3;
          }
        } else if (pattern === 'falling_leaves') {
          // Behavior map: gravity=4.5/9.81 × g, drag=0.65 on all axes (willow-drag tail)
          trailGrav0 = 4.5 / 9.81;
          trailGrav1 = 4.5 / 9.81;
          trailDragH0 = 0.65;
          trailDragH1 = 0.65;
          trailDragV0 = 0.65;
          trailDragV1 = 0.65;
        }

        // Trail segment start
        const sx0 = dragPos(vx, t0, trailDragH0);
        const sy0 = dragPos(vy, t0, trailDragV0) + 0.5 * GRAVITY * trailGrav0 * t0 * t0;
        const sz0 = dragPos(vz, t0, trailDragH0);
        tPos[base2] = sx0 + wTrail[0] * t0 * t0 * 0.3;
        tPos[base2 + 1] = sy0;
        tPos[base2 + 2] = sz0 + wTrail[2] * t0 * t0 * 0.3;

        // Trail segment end
        const sx1 = dragPos(vx, t1, trailDragH1);
        const sy1 = dragPos(vy, t1, trailDragV1) + 0.5 * GRAVITY * trailGrav1 * t1 * t1;
        const sz1 = dragPos(vz, t1, trailDragH1);
        tPos[base2 + 3] = sx1 + wTrail[0] * t1 * t1 * 0.3;
        tPos[base2 + 4] = sy1;
        tPos[base2 + 5] = sz1 + wTrail[2] * t1 * t1 * 0.3;
        
        const segFrac = s / TRAIL_LENGTH;
        const segFade = fadeCubed * Math.pow(1 - segFrac, 2.5) * 0.95;
        const endFade = fadeCubed * Math.pow(1 - (s + 1) / TRAIL_LENGTH, 2.5) * 0.95;

        // trailWarmth: 0 at segment head → 1 at segment tail
        const trailWarmth = Math.pow(segFrac, 0.4);

        // ── Atlas-driven thermal trail head colour ─────────────────────────
        // Sample the atlas blackbody temperature at this star's lifecycle
        // position to derive the trail head colour physically.
        // tempK range: ~8000K (burst flash, near-white) → ~900K (dying ember,
        // deep orange-red).  Map linearly to a white-hot / ember-orange blend.
        const atlasT = getAtlasTempKAtTNorm(pattern, starAge);
        // Normalise: 900K=0 (ember), 6500K=1 (white-hot)
        const tempNorm = THREE.MathUtils.clamp((atlasT - 900) / (6500 - 900), 0, 1);
        // White-hot (high T) → chemical colour (mid T) → ember orange (low T)
        const headR = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.90, r, tempNorm),       // ember → chemical
          1.20,                                            // white-hot peak
          tempNorm * tempNorm                              // quadratic, so heat is concentrated at flash
        );
        const headG = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.24, g, tempNorm),
          1.12,
          tempNorm * tempNorm
        );
        const headB = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.02, b, tempNorm),
          1.05,
          tempNorm * tempNorm
        );

        // Tail of trail: fades to chemical colour at reduced brightness
        const tailR = r * 0.72;
        const tailG = g * 0.48;
        const tailB = b * 0.18;

        const trR = THREE.MathUtils.lerp(headR, tailR, trailWarmth);
        const trG = THREE.MathUtils.lerp(headG, tailG, trailWarmth);
        const trB = THREE.MathUtils.lerp(headB, tailB, trailWarmth);

        tCol[base2] = trR * segFade;
        tCol[base2 + 1] = trG * segFade;
        tCol[base2 + 2] = trB * segFade;
        tCol[base2 + 3] = trR * endFade;
        tCol[base2 + 4] = trG * endFade;
        tCol[base2 + 5] = trB * endFade;
      }
    }

    // ── Crossette sub-breaks: spawn exactly 4 directional arms at 40% life ──
    if (pattern === 'crossette' && crossetteSubData) {
      for (let i = 0; i < STAR_COUNT; i++) {
        const lt = lifetimes[i];
        const starAge = Math.min(1, t / lt);
        if (starAge > 0.4 && !crossetteSplitRef.current.has(i)) {
          crossetteSplitRef.current.add(i);
          const parentPx = pos[i * 3], parentPy = pos[i * 3 + 1], parentPz = pos[i * 3 + 2];
          const pvx = velocities[i * 3], pvy = velocities[i * 3 + 1], pvz = velocities[i * 3 + 2];
          // Compute perpendicular axes to parent velocity for 4-arm cross
          const pSpeed = Math.sqrt(pvx * pvx + pvy * pvy + pvz * pvz) || 1;
          const dxN = pvx / pSpeed, dyN = pvy / pSpeed, dzN = pvz / pSpeed;
          // Find a perpendicular vector (cross with up, fallback to right)
          let perpX = -dzN, perpY = 0, perpZ = dxN;
          const perpLen = Math.sqrt(perpX * perpX + perpZ * perpZ);
          if (perpLen < 0.01) { perpX = 1; perpY = 0; perpZ = 0; }
          else { perpX /= perpLen; perpZ /= perpLen; }
          // Second perpendicular via cross product
          const perp2X = dyN * perpZ - dzN * perpY;
          const perp2Y = dzN * perpX - dxN * perpZ;
          const perp2Z = dxN * perpY - dyN * perpX;
          
          const subSpeed = breakSpeed * 0.4;
          const subCount = 4; // exactly 4 arms — crossette = cross
          for (let s = 0; s < subCount && crossetteSubData.activeCount < CROSSETTE_SUB_COUNT; s++) {
            const idx = crossetteSubData.activeCount;
            const armAngle = (s / 4) * Math.PI * 2;
            const jitter = (sparkleSeeds[i] + s * 17.3) % 1 * 0.14 - 0.07; // ±4° cone
            const cosA = Math.cos(armAngle + jitter), sinA = Math.sin(armAngle + jitter);
            // Arm direction in the plane perpendicular to parent velocity
            const armDx = perpX * cosA + perp2X * sinA;
            const armDy = perpY * cosA + perp2Y * sinA;
            const armDz = perpZ * cosA + perp2Z * sinA;
            crossetteSubData.velocities[idx * 3] = armDx * subSpeed;
            crossetteSubData.velocities[idx * 3 + 1] = armDy * subSpeed;
            crossetteSubData.velocities[idx * 3 + 2] = armDz * subSpeed;
            crossetteSubData.positions[idx * 3] = parentPx;
            crossetteSubData.positions[idx * 3 + 1] = parentPy;
            crossetteSubData.positions[idx * 3 + 2] = parentPz;
            crossetteSubData.spawnTimes[idx] = t;
            crossetteSubData.activeCount++;
          }
        }
      }
      // Simulate crossette sub-particles with increased gravity
      for (let i = 0; i < crossetteSubData.activeCount; i++) {
        const subAge = t - crossetteSubData.spawnTimes[i];
        const subFade = Math.max(0, 1 - subAge / 0.8);
        const svx = crossetteSubData.velocities[i * 3];
        const svy = crossetteSubData.velocities[i * 3 + 1];
        const svz = crossetteSubData.velocities[i * 3 + 2];
        const spx = crossetteSubData.positions[i * 3] + dragPos(svx, subAge, dragCoeff * 1.2);
        const spy = crossetteSubData.positions[i * 3 + 1] + dragPos(svy, subAge, dragCoeff * 1.2) + 0.5 * GRAVITY * 1.5 * subAge * subAge;
        const spz = crossetteSubData.positions[i * 3 + 2] + dragPos(svz, subAge, dragCoeff * 1.2);
        // Write into reserved tail region of buffer (last 15%)
        const reserveStart = Math.floor(STAR_COUNT * 0.85);
        const targetIdx = reserveStart + (i % (STAR_COUNT - reserveStart));
        if (subFade > 0.01) {
          pos[targetIdx * 3] = spx; pos[targetIdx * 3 + 1] = spy; pos[targetIdx * 3 + 2] = spz;
          cols[targetIdx * 3] = baseColor.r * subFade; cols[targetIdx * 3 + 1] = baseColor.g * subFade; cols[targetIdx * 3 + 2] = baseColor.b * subFade;
          sizes[targetIdx] = baseSize * 0.6 * subFade;
        }
      }
    }

    // ── Multi-break: 2nd break at 35–50% + 3rd break at 60–75% ───────────
    // Atlas:  second_break tTrigger=0.35, parentFraction=0.35, 8 sub-stars
    //         third_break  tTrigger=0.60, parentFraction=0.20, 6 sub-stars
    // Implementation: every star participates in both sub-bursts but only
    // 35% / 20% of stars (selected by seed) show the extra sub-burst visual.
    if (pattern === 'multi_break') {
      for (let i = 0; i < STAR_COUNT; i++) {
        const lt = lifetimes[i];
        const starAge = Math.min(1, t / lt);

        // ── 2nd break (tTrigger 0.35) ─────────────────────────────────────
        if (starAge > 0.35 && starAge < 0.90 && (sparkleSeeds[i] % 100) < 35) {
          // Only the 35%-selected stars show the 2nd sub-burst
          const subAge2  = (starAge - 0.35) / 0.55;
          const subFade2 = Math.max(0, 1 - subAge2 * subAge2);
          const reIgn2   = subAge2 < 0.05 ? (1 - subAge2 / 0.05) * 1.8 : 0;
          const sub2Theta = sparkleSeeds[i] * 6.28;
          const sub2Phi   = Math.acos(2 * ((sparkleSeeds[i] * 3.7) % 1) - 1);
          const sub2Speed = breakSpeed * 0.30 * (0.5 + ((sparkleSeeds[i] * 7.3) % 1) * 0.5);
          const sub2T     = (starAge - 0.35) * lt / (starLife * 0.88) * 0.75;
          const parentPx2 = pos[i * 3], parentPy2 = pos[i * 3 + 1], parentPz2 = pos[i * 3 + 2];
          const sv2x = Math.sin(sub2Phi) * Math.cos(sub2Theta) * sub2Speed;
          const sv2y = Math.cos(sub2Phi) * sub2Speed;
          const sv2z = Math.sin(sub2Phi) * Math.sin(sub2Theta) * sub2Speed;
          pos[i * 3]     = parentPx2 + dragPos(sv2x, sub2T, dragCoeff * 1.2);
          pos[i * 3 + 1] = parentPy2 + dragPos(sv2y, sub2T, dragCoeff * 1.2) + 0.5 * GRAVITY * sub2T * sub2T;
          pos[i * 3 + 2] = parentPz2 + dragPos(sv2z, sub2T, dragCoeff * 1.2);
          const bright2 = (subFade2 + reIgn2) * 0.85;
          cols[i * 3] = baseColor.r * bright2; cols[i * 3 + 1] = baseColor.g * bright2; cols[i * 3 + 2] = baseColor.b * bright2;
          sizes[i] = baseSize * 0.75 * Math.max(0.18, subFade2);
        }

        // ── 3rd break (tTrigger 0.60) — 20% of stars, smaller/dimmer ─────
        if (starAge > 0.60 && starAge < 0.95 && (sparkleSeeds[i] % 100) < 20) {
          const subAge3  = (starAge - 0.60) / 0.35;
          const subFade3 = Math.max(0, 1 - subAge3 * subAge3);
          const reIgn3   = subAge3 < 0.04 ? (1 - subAge3 / 0.04) * 1.5 : 0;
          const sub3Theta = (sparkleSeeds[i] * 2.71) % (Math.PI * 2);
          const sub3Phi   = Math.acos(2 * ((sparkleSeeds[i] * 5.13) % 1) - 1);
          const sub3Speed = breakSpeed * 0.22 * (0.4 + ((sparkleSeeds[i] * 11.7) % 1) * 0.6);
          const sub3T     = (starAge - 0.60) * lt / (starLife * 0.88) * 0.65;
          const parentPx3 = pos[i * 3], parentPy3 = pos[i * 3 + 1], parentPz3 = pos[i * 3 + 2];
          const sv3x = Math.sin(sub3Phi) * Math.cos(sub3Theta) * sub3Speed;
          const sv3y = Math.cos(sub3Phi) * sub3Speed;
          const sv3z = Math.sin(sub3Phi) * Math.sin(sub3Theta) * sub3Speed;
          pos[i * 3]     = parentPx3 + dragPos(sv3x, sub3T, dragCoeff * 1.3);
          pos[i * 3 + 1] = parentPy3 + dragPos(sv3y, sub3T, dragCoeff * 1.3) + 0.5 * GRAVITY * sub3T * sub3T;
          pos[i * 3 + 2] = parentPz3 + dragPos(sv3z, sub3T, dragCoeff * 1.3);
          const bright3 = (subFade3 + reIgn3) * 0.70;
          cols[i * 3] = baseColor.r * bright3; cols[i * 3 + 1] = baseColor.g * bright3; cols[i * 3 + 2] = baseColor.b * bright3;
          sizes[i] = baseSize * 0.55 * Math.max(0.15, subFade3);
        }
      }
    }

    // ── Pistil simulation ──
    if (pistilData && pistilBuffers && pistilRef.current) {
      const pp = pistilBuffers.positions;
      const pc = pistilBuffers.colors;
      const ps = pistilBuffers.sizes;
      const plv = pistilBuffers.lives;
      const pistilDrag = dragCoeff * 0.8;
      const pistilGravMult = gravityMult * 0.7;
      const pistilDelay = pattern === 'brocade_crown' ? 0.25 : 0.15;
      for (let i = 0; i < PISTIL_COUNT; i++) {
        const pvx = pistilData.velocities[i * 3];
        const pvy = pistilData.velocities[i * 3 + 1];
        const pvz = pistilData.velocities[i * 3 + 2];
        const plt = pistilData.lifetimes[i];
        const delayedT = Math.max(0, t - pistilDelay);
        const pistilAge = Math.min(1, delayedT / plt);
        
        if (t < pistilDelay) {
          // Pre-delay: pistil invisible
          pp[i * 3] = 0; pp[i * 3 + 1] = 0; pp[i * 3 + 2] = 0;
          pc[i * 3] = 0; pc[i * 3 + 1] = 0; pc[i * 3 + 2] = 0;
          ps[i] = 0;
          plv[i] = 0;
        } else {
          const pistilFade = Math.exp(-pistilAge * 4.0);
          // Ignition flash when pistil just detonates
          const ignitionFlash = delayedT < 0.08 ? (1 - delayedT / 0.08) * 1.5 : 0;
          pp[i * 3] = dragPos(pvx, delayedT, pistilDrag) + w[0] * delayedT * delayedT * 0.2;
          pp[i * 3 + 1] = dragPos(pvy, delayedT, pistilDrag) + 0.5 * GRAVITY * pistilGravMult * delayedT * delayedT;
          pp[i * 3 + 2] = dragPos(pvz, delayedT, pistilDrag) + w[2] * delayedT * delayedT * 0.2;
          const flashBoost = 1 + ignitionFlash;
          pc[i * 3] = Math.min(1.5, pistilBaseColor.r * pistilFade * flashBoost + ignitionFlash * 0.3);
          pc[i * 3 + 1] = Math.min(1.5, pistilBaseColor.g * pistilFade * flashBoost + ignitionFlash * 0.25);
          pc[i * 3 + 2] = Math.min(1.5, pistilBaseColor.b * pistilFade * flashBoost + ignitionFlash * 0.15);
          ps[i] = baseSize * 0.7 * Math.max(0.1, pistilFade) * (1 + ignitionFlash * 0.5);
          plv[i] = pistilAge;
        }
      }
      const piGeo = pistilRef.current.geometry;
      const piPos = piGeo.getAttribute('position') as THREE.BufferAttribute;
      const piCol = piGeo.getAttribute('color') as THREE.BufferAttribute;
      const piSize = piGeo.getAttribute('aSize') as THREE.BufferAttribute;
      const piLife = piGeo.getAttribute('aLife') as THREE.BufferAttribute;
      if (piPos) { piPos.array = pp; piPos.needsUpdate = true; }
      if (piCol) { piCol.array = pc; piCol.needsUpdate = true; }
      if (piSize) { piSize.array = ps; piSize.needsUpdate = true; }
      if (piLife) { piLife.array = plv; piLife.needsUpdate = true; }
    }

    const pGeo = pointsRef.current.geometry;
    const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = pGeo.getAttribute('color') as THREE.BufferAttribute;
    const sizeAttr = pGeo.getAttribute('aSize') as THREE.BufferAttribute;
    const lifeAttr = pGeo.getAttribute('aLife') as THREE.BufferAttribute;
    if (posAttr) { posAttr.array = pos; posAttr.needsUpdate = true; }
    if (colAttr) { colAttr.array = cols; colAttr.needsUpdate = true; }
    if (sizeAttr) { sizeAttr.array = sizes; sizeAttr.needsUpdate = true; }
    if (lifeAttr) { lifeAttr.array = lives; lifeAttr.needsUpdate = true; }
    // Pass 1: feed current velocities into vertex shader for stretch effect
    const velAttr = pGeo.getAttribute('aVel') as THREE.BufferAttribute | undefined;
    if (velAttr) { velAttr.array = particleBuffers.vels; velAttr.needsUpdate = true; }

    const lGeo = trailRef.current.geometry;
    const tPosAttr = lGeo.getAttribute('position') as THREE.BufferAttribute;
    const tColAttr = lGeo.getAttribute('color') as THREE.BufferAttribute;
    if (tPosAttr) { tPosAttr.array = tPos; tPosAttr.needsUpdate = true; }
    if (tColAttr) { tColAttr.array = tCol; tColAttr.needsUpdate = true; }
  });

  const flashSize = 0.6 + caliber * 0.8;

  return (
    <group position={position}>
      <points ref={pointsRef} material={starMaterial} frustumCulled={false} renderOrder={50}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particleBuffers.positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[particleBuffers.colors, 3]} />
          <bufferAttribute attach="attributes-aSize" args={[particleBuffers.sizes, 1]} />
          <bufferAttribute attach="attributes-aLife" args={[particleBuffers.lives, 1]} />
          <bufferAttribute attach="attributes-aVel" args={[particleBuffers.vels, 3]} />
        </bufferGeometry>
      </points>
      
      <lineSegments ref={trailRef} frustumCulled={false} renderOrder={50}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particleBuffers.trailPos, 3]} />
          <bufferAttribute attach="attributes-color" args={[particleBuffers.trailCol, 3]} />
        </bufferGeometry>
        <lineBasicMaterial vertexColors transparent opacity={Math.min(1, 0.8 * tailFactor)} depthWrite={false} depthTest={true} blending={THREE.AdditiveBlending} linewidth={3} />
      </lineSegments>

      {/* Pistil — inner burst with different color */}
      {hasPistil && pistilBuffers && (
        <points ref={pistilRef} material={starMaterial} frustumCulled={false} renderOrder={50}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[pistilBuffers.positions, 3]} />
            <bufferAttribute attach="attributes-color" args={[pistilBuffers.colors, 3]} />
            <bufferAttribute attach="attributes-aSize" args={[pistilBuffers.sizes, 1]} />
            <bufferAttribute attach="attributes-aLife" args={[pistilBuffers.lives, 1]} />
          </bufferGeometry>
        </points>
      )}
      
      {/* Core flash — chemical-colour temperature-accurate, 80ms */}
      {progress < 0.08 && (
        <mesh renderOrder={100}>
          <sphereGeometry args={[flashSize * 0.3 * (1 + progress * 15), 8, 8]} />
          <meshBasicMaterial color={flashColor} transparent opacity={0.72 * (1 - progress / 0.08)} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={true} />
        </mesh>
      )}
      {/* Halo — color-synced, 150ms */}
      {!isClusterDiadem && progress < 0.15 && (
        <mesh renderOrder={99}>
          <sphereGeometry args={[flashSize * (1 + progress * 10), 8, 8]} />
          <meshBasicMaterial color={color} transparent opacity={0.35 * Math.pow(1 - progress / 0.15, 2)} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={true} />
        </mesh>
      )}
      {/* Shockwave ring — expanding white ring, 200ms */}
      {progress < 0.20 && (
        <mesh renderOrder={98} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[flashSize * progress * 18, flashSize * progress * 18 + flashSize * 0.15, 32]} />
          <meshBasicMaterial color="#FFFFFF" transparent opacity={0.3 * Math.pow(1 - progress / 0.20, 2)} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={true} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* Volumetric smoke cloud — expands from burst center */}
      {progress > 0.35 && (
        <>
          <SmokeTrail
            position={[0, 0, 0]}
            progress={(progress - 0.35) / 0.65}
            intensity={0.8}
            color={color}
            caliber={caliber}
          />
          {/* Expanding volumetric smoke sphere */}
          <mesh renderOrder={45}>
            <sphereGeometry args={[
              (caliber * 0.8 + 1.5) * Math.min(1, (progress - 0.35) / 0.3) * 3,
              12, 12
            ]} />
            <meshBasicMaterial
              color={_smokeBlendResult.copy(_smokeBlendColor.set(color).lerp(_smokeGrayTarget, 0.7))}
              transparent
              opacity={0.04 * Math.pow(Math.max(0, 1 - (progress - 0.35) / 0.65), 1.5)}
              depthWrite={false}
depthTest={true}
            />
          </mesh>
          {/* Secondary smoke wisps rising */}
          {progress > 0.5 && (
            <mesh position={[0, (progress - 0.5) * caliber * 2, 0]} renderOrder={44}>
              <sphereGeometry args={[
                (caliber * 0.5 + 1) * Math.min(1, (progress - 0.5) / 0.2) * 2,
                8, 8
              ]} />
              <meshBasicMaterial
                color={_smokeBlendResult}
                transparent
                opacity={0.025 * Math.pow(Math.max(0, 1 - (progress - 0.5) / 0.5), 2)}
                depthWrite={false}
                depthTest={true}
              />
            </mesh>
          )}
        </>
      )}
      {/* Ember particles — falling hot debris with glow trail */}
      {progress > 0.25 && (
        <EmberParticles
          position={[0, 0, 0]}
          color={color}
          progress={(progress - 0.25) / 0.75}
          spreadRadius={caliber * 3.5}
          startHeight={0}
        />
      )}
    </group>
  );
});

// ═══════════════════════════════════════════════════════════════════════
// LightPoint
// ═══════════════════════════════════════════════════════════════════════
function LightPoint({ position, color }: { position: [number, number, number]; color: string }) {
  return <QuadcopterModel position={position} color={color} />;
}

// ═══════════════════════════════════════════════════════════════════════
// estimateFireworkStarCost
// ═══════════════════════════════════════════════════════════════════════
// eslint-disable-next-line react-refresh/only-export-components
export function estimateFireworkStarCost(
  effect: (typeof EFFECT_LIBRARY)[number],
  particleDensity: number,
  isMobileViewport: boolean
) {
  const caliber = Math.max(1, effect.caliber || 4);
  const densityScale = THREE.MathUtils.clamp(particleDensity, 0.5, 2.0);
  const budgets = getNiagaraBudgets(isMobileViewport);

  const shellStars = Math.max(
    24,
    Math.min(budgets.maxStarsPerBurst, Math.round((60 + caliber * caliber * 10) * densityScale))
  );
  let stars = shellStars;

  if (effect.partType === 'cake') stars *= 1.2;
  else if (effect.partType === 'candle') stars *= 0.8;
  else if (effect.partType === 'mine') stars *= 0.9;
  else if (effect.partType === 'waterfall') stars *= 0.6;

  if (effect.id.startsWith('mburst-')) stars *= effect.id === 'mburst-02' ? 3.2 : 2.4;

  return Math.max(32, Math.min(budgets.maxStarBudget, Math.round(stars)));
}

// ═══════════════════════════════════════════════════════════════════════
// TimelineEffects — renders all timeline-driven VFX
// ═══════════════════════════════════════════════════════════════════════
export function TimelineEffects({ onBurstCountChange }: { onBurstCountChange?: (count: number) => void } = {}) {
  useRenderCounter('TimelineEffects');
  const { camera } = useThree();
  const timelineItems = useProjectStore(s => s.timelineItems);
  const currentTime = useProjectStore(s => s.currentTime);
  const positions = useProjectStore(s => s.positions);
  const wind = useProjectStore(s => s.wind);
  const sceneSettings = useSceneStore(st => st.settings);
  const { getHeight } = useTerrainHeightCache(positions, sceneSettings.google3DTilesEnabled);

  // ── SFX Engine ─────────────────────────────────────────────────────────
  // Manages acoustic firework SFX timing (boom, crackle, hiss) per burst.
  // Plays from /sfx/*.mp3 — silent if files are absent.
  const { sfxManager } = useSfxEngine();
  // Track which timeline-item IDs have had their SFX burst registered so we
  // don't re-register on every re-render.
  const sfxRegisteredRef = useRef<Set<string>>(new Set());
  // Track which IDs are currently active to clean up on removal
  const sfxActiveRef = useRef<Set<string>>(new Set());
  const activeEffects = useMemo(() => {
    const effectScale = sceneSettings.effectScale;
    const weatherDampening = sceneSettings.weather === 'heavy-rain' ? 0.6 :
      sceneSettings.weather === 'light-rain' ? 0.8 :
      sceneSettings.weather === 'fog' ? 0.7 : 1.0;
    const humidityFactor = 1 - sceneSettings.humidity * 0.3;

    return timelineItems.map((item) => {
      let effect = getEffectById(item.effectId);

      if (!effect && item.effectId.startsWith('vdl-')) {
        const vdlText = item.notes?.match(/VDL:\s*([^|]+)/i)?.[1]?.trim();
        if (vdlText) {
          const parsed = parseVDL(vdlText);
          if (parsed.valid) {
            effect = {
              ...vdlToEffect(parsed),
              id: item.effectId,
              icon: '🎆',
              type: 'firework',
              partType: parsed.partType as (typeof EFFECT_LIBRARY)[number]['partType'],
              duration: Math.max(0.8, parsed.duration),
            } as (typeof EFFECT_LIBRARY)[number];
          }
        }
      }

      if (effect && effect.vdl && !item.effectId.startsWith('vdl-')) {
        const parsed = parseVDL(effect.vdl);
        if (parsed.valid) {
          const vdlDerived = vdlToEffect(parsed);
          // The manufacturer's declared size, height and device type win over
          // what the VDL text implies: "Flame Projector" parsed as a 55 m
          // effect and "CO2 Jet" as a shell. VDL still adds the look (colours,
          // pattern, trails…).
          effect = {
            ...effect,
            caliber: effect.caliber || vdlDerived.caliber,
            heightMeters: effect.heightMeters || vdlDerived.heightMeters,
            prefire: vdlDerived.prefire ?? effect.prefire,
            partType: (effect.partType || vdlDerived.partType) as (typeof EFFECT_LIBRARY)[number]['partType'],
            pattern: vdlDerived.pattern || effect.pattern,
            shotCount: vdlDerived.shotCount || effect.shotCount,
            angleOffset: vdlDerived.angleOffset ?? effect.angleOffset,
            trailType: vdlDerived.trailType || effect.trailType,
            noTrail: vdlDerived.noTrail ?? effect.noTrail,
            secondaryColor: vdlDerived.secondaryColor || effect.secondaryColor,
            colorTransition: vdlDerived.colorTransition || effect.colorTransition,
            hasPistil: vdlDerived.hasPistil ?? effect.hasPistil,
            pistilColor: vdlDerived.pistilColor || effect.pistilColor,
            firingPattern: vdlDerived.firingPattern || effect.firingPattern,
            impliesTrail: vdlDerived.impliesTrail ?? effect.impliesTrail,
            niagaraProfile: vdlDerived.niagaraProfile || effect.niagaraProfile,
          } as typeof effect;
        }
      }

      if (!effect) return null;

      // Overlay .fwe-derived palette/shotCount + normalize pattern aliases
      // (multibreak→multi_break, dragonegg→dragon_egg, …) so FireworkBurst
      // dispatches the correct geometry case at the correct time.
      effect = enrichEffectFromFwe(effect);
      // Caliber picked for this cue (library chips / Properties) resizes the effect.
      effect = withCaliber(effect, item.caliberOverride);

      let resolvedPos = item.position;
      let launchHeading = 0;
      let launchPitch = 85;
      if (item.positionId) {
        const linkedPos = positions.find(p => p.id === item.positionId);
        if (linkedPos) {
          resolvedPos = { x: linkedPos.x, y: linkedPos.y, z: linkedPos.z };
          launchHeading = item.cueHeading ?? linkedPos.heading ?? 0;
          launchPitch = item.cuePitch ?? linkedPos.pitch ?? 85;
        }
      }

      const caliber = effect.caliber || 4;
      const partType = (effect.partType || 'shell') as FinalePartType;
      const isShellType = partType === 'shell' || partType === 'single_shot' || partType === 'rocket';
      const isCakeType = partType === 'cake' || partType === 'candle';
      const isGroundType = partType === 'gerb' || partType === 'waterfall' || partType === 'flame' || partType === 'fan' || partType === 'ground' || partType === 'sfx' || partType === 'light';

      const prefireDuration = getTypedPrefire(partType, caliber, effect.prefire);
      const typedDuration = getTypedDuration(partType, caliber, effect.duration, effect.shotCount);
      const weatherDuration = typedDuration * weatherDampening * humidityFactor;
      // Water jets: pump time + water still falling; weather doesn't shorten them.
      const isWater = effect.type === 'water';
      // Flames and CO2 run on the GPU gas-jet engine: the gas stays visible after the valve closes.
      const gasKind = gasJetKindOf(effect);
      const totalDuration = isWater
        ? fountainCueSpan(effect, item)
        : gasKind
          ? gasJetSpan(typedDuration, gasKind === 'flame' ? FLAME_PROFILE : CO2_PROFILE)
          : (isShellType ? prefireDuration : 0) + weatherDuration;

      if (currentTime < item.startTime || currentTime > item.startTime + totalDuration) return null;
      const elapsed = currentTime - item.startTime;

      const inPrefire = isShellType && elapsed < prefireDuration;
      const prefireProgress = prefireDuration > 0 ? Math.min(1, elapsed / prefireDuration) : 0;
      const burstProgress = isWater || gasKind
        ? elapsed / totalDuration
        : isShellType && prefireDuration > 0
          ? Math.max(0, (elapsed - prefireDuration) / weatherDuration)
          : elapsed / weatherDuration;

      return { item, effect, progress: burstProgress, inPrefire, prefireProgress, caliber, prefireDuration, resolvedPos, effectScale, effectBrightness: sceneSettings.effectBrightness, launchHeading, launchPitch };
    }).filter(Boolean) as {
      item: typeof timelineItems[0];
      effect: typeof EFFECT_LIBRARY[0];
      progress: number;
      inPrefire: boolean;
      prefireProgress: number;
      caliber: number;
      prefireDuration: number;
      resolvedPos: { x: number; y: number; z: number };
      effectScale: number;
      effectBrightness: number;
      launchHeading: number;
      launchPitch: number;
    }[];
  }, [timelineItems, currentTime, positions, sceneSettings.effectScale, sceneSettings.weather, sceneSettings.humidity, sceneSettings.effectBrightness]);

  const cappedEffects = useMemo(() => {
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    const budgets = getNiagaraBudgets(isMobileViewport);
    const maxConcurrentBursts = budgets.maxConcurrentBursts;
    const maxStarBudget = budgets.maxStarBudget;

    let burstCount = 0;
    let usedStarBudget = 0;

    return activeEffects.filter(({ effect }) => {
      if (effect.type !== 'firework') return true;
      const estimatedStars = estimateFireworkStarCost(effect, sceneSettings.particleDensity, isMobileViewport);
      const exceedsCount = burstCount >= maxConcurrentBursts;
      const exceedsBudget = usedStarBudget + estimatedStars > maxStarBudget;
      if (exceedsCount || exceedsBudget) return false;
      burstCount++;
      usedStarBudget += estimatedStars;
      return true;
    });
  }, [activeEffects, sceneSettings.particleDensity]);

  // Export burst count for PostProcessing
  const visibleBurstCount = cappedEffects.filter(e => e.effect.type === 'firework').length;
  useEffect(() => { onBurstCountChange?.(visibleBurstCount); }, [onBurstCountChange, visibleBurstCount]);
  useEffect(() => () => onBurstCountChange?.(0), [onBurstCountChange]);

  // Refresh before particle callbacks, including camera moves while paused.
  useFrame(() => updateFrustum(camera), -1);

  // ── SFX: register new bursts + tick the scheduler ────────────────────
  // All SFX side-effects run inside useFrame (not in render body) so React
  // reconciliation stays pure and the scheduler advances every animation frame.
  const cappedEffectsRef = useRef(cappedEffects);
  cappedEffectsRef.current = cappedEffects;

  useFrame(() => {
    const sfxTime = useProjectStore.getState().currentTime;
    const effects = cappedEffectsRef.current;

    const nowActiveIds = new Set<string>();
    for (const ef of effects) {
      if (ef.effect.type !== 'firework') continue;
      const id = ef.item.id;
      nowActiveIds.add(id);

      if (!sfxRegisteredRef.current.has(id) && ef.progress >= 0 && !ef.inPrefire) {
        // New burst: register with SFX manager (fires SFX at the right show time)
        const pattern = (ef.effect.pattern || 'peony') as BurstPattern;
        const caliberMm = (ef.effect.caliber || 4) * 25.4;
        const burstHeightM = (ef.resolvedPos.y + getHeight(ef.resolvedPos.x, ef.resolvedPos.z))
          + ((ef.effect.heightMeters || 4) * ef.effectScale);
        const burstShowTime = ef.item.startTime + (ef.prefireDuration ?? 0);
        sfxManager.registerBurst(pattern, caliberMm, burstHeightM, burstShowTime);
        sfxRegisteredRef.current.add(id);
        resumeSfxContext();   // unblock autoplay on first burst
      }
    }

    // Evict IDs no longer visible — allows re-registration on timeline scrub
    for (const id of sfxActiveRef.current) {
      if (!nowActiveIds.has(id)) sfxRegisteredRef.current.delete(id);
    }
    sfxActiveRef.current = nowActiveIds;

    sfxManager.tick(sfxTime);
  });

  return (
    <>
      {cappedEffects.map(({ item, effect, progress, inPrefire, prefireProgress, caliber, resolvedPos, effectScale, effectBrightness, launchHeading, launchPitch }) => {
        const terrainOffset = getHeight(resolvedPos.x, resolvedPos.z);
        const pos: [number, number, number] = [resolvedPos.x, resolvedPos.y + terrainOffset, resolvedPos.z];
        const pt = effect.partType;
        // A ground anchor can be outside the view while the aerial effect is visible.
        // Aerial particles perform their own visibility check at the burst center.
        if (effect.type !== 'firework' && !isSphereInFrustum(pos[0], pos[1], pos[2], 50)) return null;
        const eid = effect.id;

        if (inPrefire && pt !== 'rocket') {
          return (
            <PrefireShell
              key={`prefire-${item.id}`}
              position={pos}
              color={effect.color}
              progress={prefireProgress}
              caliber={caliber}
              heading={launchHeading}
              pitch={launchPitch}
            />
          );
        }

        const isShell = pt === 'shell' || pt === 'single_shot';
        const realBreakHeight = getBreakHeight(caliber) * effectScale;
        
        const posHeadingRad = (launchHeading || 0) * (Math.PI / 180);
        const posPitchRad = (launchPitch || 85) * (Math.PI / 180);
        
        const effPan = (item.pan ?? 90) * (Math.PI / 180);
        const effTilt = (item.tilt ?? 0) * (Math.PI / 180);
        
        // GC-free: reuse pre-allocated singletons (synchronous per-burst, safe)
        _rPosEuler.set(0, -posHeadingRad, 0, 'YZX');
        _rPosQuat.setFromEuler(_rPosEuler);
        _rPitchAxis.set(1, 0, 0).applyQuaternion(_rPosQuat);
        _rPitchQuat.setFromAxisAngle(_rPitchAxis, -(Math.PI / 2 - posPitchRad));
        _rPosQuat.multiply(_rPitchQuat);
        
        _rEffEuler.set(effTilt, effPan - Math.PI / 2, 0, 'YXZ');
        _rEffQuat.setFromEuler(_rEffEuler);
        
        _rPosQuat.multiply(_rEffQuat);
        _rLaunchDir.set(0, 1, 0).applyQuaternion(_rPosQuat).normalize();
        
        // Shells break along the launch direction. Rockets climb vertically in
        // RocketEffect, so their main burst must sit at the rocket apogee —
        // previously it fell back to `pos` and exploded on the ground.
        const burstPos: [number, number, number] = isShell
          ? [
              pos[0] + _rLaunchDir.x * realBreakHeight,
              pos[1] + _rLaunchDir.y * realBreakHeight,
              pos[2] + _rLaunchDir.z * realBreakHeight,
            ]
          : pt === 'rocket'
            ? [pos[0], pos[1] + getRocketApogee(caliber), pos[2]]
            : pos;

        const scaledHeight = (effect.heightMeters || 4) * effectScale;

        const vdlAngle = effect.angleOffset || 0;
        const vdlTrailType = effect.trailType;
        const vdlNoTrail = effect.noTrail;
        const vdlSecondaryColor = effect.secondaryColor;
        const vdlColorTransition = effect.colorTransition;
        const vdlHasPistil = effect.hasPistil;
        const vdlPistilColor = effect.pistilColor;
        const vdlFiringPattern = effect.firingPattern;

        const effFormulationId = effect.formulationId || autoMatchFormulation(effect.color, pt || 'shell', caliber);

        const minePresetId = (effect as any).presetId as string | undefined ?? resolveMinePresetId((effect as any).name || effect.id);
        const cakePresetId = (effect as any).presetId as string | undefined ?? resolveCakeShotPresetId((effect as any).name || effect.id);
        const shellPresetId = (effect as any).presetId as string | undefined
          ?? resolveShellPresetId((effect as any).name)
          ?? (effect.id.startsWith('finale-shell-') ? effect.id.slice('finale-shell-'.length) : undefined);

        // Mines são dispositivos de chão de spray VERTICAL (90°) por design —
        // ignorar pitch herdado de posição/cue para que o leque saia simétrico
        // ao redor do eixo Y, evitando o efeito "sempre angulado".
        if (pt === 'water_jet') {
          const linked = item.positionId ? positions.find(p => p.id === item.positionId) : undefined;
          const cue = resolveFountainCue(effect, item, linked, timelineItems);
          return (
            <WaterFountainEffect
              key={item.id}
              position={pos}
              color={effect.color}
              kind={cue.kind}
              elapsed={currentTime - item.startTime}
              duration={cue.duration}
              height={cue.height}
              lineHeading={cue.lineHeading}
              leanFrom={cue.leanFrom}
              leanTo={cue.leanTo}
              swingDeg={cue.swingDeg}
              swingPeriod={cue.swingPeriod}
              rampS={sceneSettings.fountainPumpRampS ?? DEFAULT_PUMP_RAMP_S}
              windSpeed={wind.enabled ? wind.speed : 0}
              windDirection={wind.direction}
              brightness={sceneSettings.effectBrightness}
              lowQuality={typeof window !== 'undefined' && window.innerWidth < 768}
              reflection={sceneSettings.waterEnabled}
            />
          );
        }
        if (pt === 'mine') return <MineEffect key={item.id} position={pos} color={effect.color} progress={progress} caliber={caliber} angleOffset={vdlAngle} heightMeters={effect.heightMeters} formulationId={effFormulationId} launchHeading={launchHeading} launchPitch={90} presetId={minePresetId} />;
        if (pt === 'candle') return <RomanCandleEffect key={item.id} position={pos} color={effect.color} progress={progress} shotCount={effect.shotCount || 8} caliber={caliber} angleOffset={vdlAngle} formulationId={effFormulationId} launchHeading={launchHeading} launchPitch={launchPitch} />;
        if (pt === 'waterfall') return <WaterfallEffect key={item.id} position={pos} color={effect.color} progress={progress} width={scaledHeight} caliber={caliber} formulationId={effFormulationId} />;
        if (pt === 'gerb') return <GerbEffect key={item.id} position={pos} color={effect.color} progress={progress} height={scaledHeight} caliber={caliber} formulationId={effFormulationId} />;
        const gasKind = gasJetKindOf(effect);
        if (gasKind) {
          return (
            <GasJetEffect
              key={item.id}
              position={pos}
              color={effect.color}
              kind={gasKind}
              elapsed={currentTime - item.startTime}
              duration={getTypedDuration((pt || 'flame') as FinalePartType, caliber, effect.duration, effect.shotCount)}
              height={scaledHeight || (gasKind === 'flame' ? 6 : 6)}
              heading={launchHeading}
              pitch={eid === 'sfx-02' ? 0 : gasKind === 'flame' ? (launchPitch ?? 90) : 90}
              windSpeed={wind.enabled ? wind.speed : 0}
              windDirection={wind.direction}
              brightness={sceneSettings.effectBrightness}
              lowQuality={typeof window !== 'undefined' && window.innerWidth < 768}
            />
          );
        }
        if (pt === 'girandola') return <GirandolaEffect key={item.id} position={pos} color={effect.color} progress={progress} caliber={caliber} />;
        if (pt === 'cake') return <CakeEffect key={item.id} position={pos} color={effect.color} progress={progress} shotCount={effect.shotCount || 25} pattern={vdlFiringPattern} caliber={caliber} formulationId={effFormulationId} launchHeading={launchHeading} launchPitch={launchPitch} presetId={cakePresetId} />;
        if (pt === 'laser') return <LaserEffect key={item.id} position={pos} color={effect.color} progress={progress} pattern={effect.laserPattern || 'fan'} beamCount={effect.beamCount || 8} />;
        if (pt === 'light') {
          // Light cues SEMPRE renderizam algo visível. Com beamType → moving-head
          // dedicado; sem beamType → cone aditivo vertical do GenericFXFallback
          // (antes virava QuadcopterModel invisível).
          if (effect.beamType) return <MovingHeadEffect key={item.id} position={pos} color={effect.color} progress={progress} beamType={effect.beamType} />;
          return <GenericFXFallback key={item.id} position={pos} color={effect.color} progress={progress} kind="light" id={eid} />;
        }

        if (eid === 'sfx-06' || eid === 'sfx-07') return <ConfettiEffect key={item.id} position={pos} color={effect.color} progress={progress} />;
        if (eid === 'sfx-08') return <FogMachineEffect key={item.id} position={pos} color={effect.color} progress={progress} spread={8 + (scaledHeight || 4)} />;
        if (eid === 'sfx-09') return <HazeMachineEffect key={item.id} position={pos} color={effect.color} progress={progress} radius={16 + (scaledHeight || 4)} />;
        if (eid === 'sfx-10') return <SnowMachineEffect key={item.id} position={pos} progress={progress} width={6 + (scaledHeight || 4)} height={Math.max(6, (scaledHeight || 8) * 1.2)} />;
        if (eid === 'sfx-11') return <BubbleMachineEffect key={item.id} position={pos} color={effect.color} progress={progress} spread={6 + (scaledHeight || 3)} />;

        if (eid.startsWith('comet-')) return <CometEffect key={item.id} position={pos} color={effect.color} progress={progress} direction={eid === 'comet-02' ? 'down' : 'up'} caliber={caliber} angleOffset={vdlAngle} formulationId={effFormulationId} launchHeading={launchHeading} launchPitch={launchPitch} />;
        if (eid.startsWith('mburst-')) return <MultiBurstEffect key={item.id} position={burstPos} color={effect.color} progress={progress} burstCount={eid === 'mburst-02' ? 5 : 3} caliber={caliber} />;
        if (eid.startsWith('fan-')) return <FanEffect key={item.id} position={pos} color={effect.color} progress={progress} spreadAngle={eid === 'fan-02' ? 180 : 90} caliber={caliber} formulationId={effFormulationId} launchHeading={launchHeading} launchPitch={launchPitch} />;

        if (pt === 'rocket') return (
          <group key={item.id}>
            {prefireProgress < 1 && (
              <RocketEffect position={pos} color={effect.color} progress={prefireProgress} caliber={caliber} showBurst={false} />
            )}
            {progress > 0 && (
              <FireworkBurst
                position={burstPos} color={effect.color} progress={progress} caliber={caliber}
                pattern={effect.pattern || 'peony'} angleOffset={vdlAngle} trailType={vdlTrailType}
                noTrail={vdlNoTrail} secondaryColor={vdlSecondaryColor} colorTransition={vdlColorTransition}
                hasPistil={vdlHasPistil} pistilColor={vdlPistilColor} niagaraProfile={effect.niagaraProfile}
                previewKey={item.id} presetId={shellPresetId}
              />
            )}
          </group>
        );


        if (effect.type === 'firework') return (
          <FireworkBurst 
            key={item.id}
            position={burstPos} 
            color={effect.color} 
            progress={progress} 
            caliber={caliber}
            pattern={effect.pattern || 'peony'}
            angleOffset={vdlAngle}
            trailType={vdlTrailType}
            noTrail={vdlNoTrail}
            secondaryColor={vdlSecondaryColor}
            colorTransition={vdlColorTransition}
            hasPistil={vdlHasPistil}
            pistilColor={vdlPistilColor}
            niagaraProfile={effect.niagaraProfile}
            previewKey={item.id} presetId={shellPresetId}
          />
        );
        // Fallback genérico — qualquer efeito da livraria sem renderer dedicado
        // (lancework, flame Showven SHV3xxx, drone/form placeholders, lighting
        // genérico) ainda aparece no viewport via GenericFXFallback (classifica
        // por partType + id-prefix). Antes virava QuadcopterModel invisível.
        return <GenericFXFallback key={item.id} position={pos} color={effect.color} progress={progress} kind={pt} id={eid} />;
      })}
    </>
  );
}

// Static property to expose burst count to parent


// ═══════════════════════════════════════════════════════════════════════
// LiveSFXEffects — renders effects fired from the Live SFX Console
// ═══════════════════════════════════════════════════════════════════════
export const LiveSFXEffects = React.forwardRef<object>(function LiveSFXEffects(_props, _ref) {
  const activeEffects = useLiveSfxStore((s) => s.activeEffects);
  const stopEffect = useLiveSfxStore((s) => s.stopEffect);
  const frameRef = useRef(0);

  useFrame(() => {
    if (activeEffects.length === 0) return;
    frameRef.current++;
    if (frameRef.current % 10 === 0) {
      const now = performance.now();
      for (const fx of activeEffects) {
        if (now - fx.startedAt > fx.duration) {
          stopEffect(fx.id);
        }
      }
    }
  });

  return (
    <>
      {activeEffects.map((fx) => {
        const elapsed = (performance.now() - fx.startedAt) / fx.duration;
        const progress = Math.min(1, Math.max(0, elapsed));
        if (progress >= 1) return null;

        const pos = fx.position;
        const intensityScale = fx.intensity / 255;

        switch (fx.type) {
          case 'co2':
          case 'cryo':
            return <group key={fx.id}><CryoJetEffect position={pos} color={fx.color} progress={progress} height={6 * intensityScale + 2} /></group>;
          case 'flame':
            return <group key={fx.id}><FlameEffect position={pos} color={fx.color} progress={progress} height={8 * intensityScale + 2} /></group>;
          case 'confetti':
          case 'streamer':
            return <group key={fx.id}><ConfettiEffect position={pos} color={fx.color} progress={progress} /></group>;
          case 'haze':
            return <group key={fx.id}><HazeMachineEffect position={pos} color={fx.color} progress={progress} radius={12} /></group>;
          case 'spark':
            return <group key={fx.id}><SparkShower position={pos} color={fx.color} progress={progress} height={6 * intensityScale + 2} spread={3} /></group>;
          default:
            return <group key={fx.id}><GerbEffect position={pos} color={fx.color} progress={progress} height={4 * intensityScale + 1} /></group>;
        }
      })}
    </>
  );
});
