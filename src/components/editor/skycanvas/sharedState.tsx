/**
 * SkyCanvas Shared State — Module-level singletons shared across all SkyCanvas sub-modules.
 * Eliminates prop-drilling and enables centralized per-frame scanning.
 */
import { applyCueOverrides } from '@/lib/pyroEquipment';
import * as THREE from 'three';
import { useProjectStore } from '@/store/useProjectStore';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';
import { getEffectById as getEffectByIdFromMap } from '@/data/effectLibraryMap';
import { getCompound, type ChemicalCompound } from '@/render_ultra/fireworks/particleChemistry';
import { getBreakHeight, getTypedPrefire, type FinalePartType } from '@/lib/pyroPhysics';
import type { TimelineItem } from '@/types/projectTypes';
import { resolveLaunchAxis } from '@/lib/cometBallistics';
import { useSceneStore } from '@/store/useSceneStore';

// ═══ Module-level active burst counter for conditional PostProcessing ═══
let _activeBurstCount = 0;
export function getActiveBurstCount() { return _activeBurstCount; }

// ═══ ActiveBurstScanner — centralized per-frame timeline scan ═══
export type BurstPhase = 'lift' | 'break' | 'decay';

export interface BurstSnapshot {
  id: string;
  effectId: string;
  x: number;
  y: number;
  z: number;
  color: string;
  caliber: number;
  energy: number;
  intensity: number;
  phase: BurstPhase;
  breakTime: number;
  burstElapsed: number;
  isFresh: boolean;
}

export interface ActiveBurstScanResult {
  /** All aerial-firework phases, including lift snapshots with zero light. */
  snapshots: BurstSnapshot[];
  /** Break/decay snapshots that may illuminate the scene. */
  illuminatingBursts: BurstSnapshot[];
  freshBursts: BurstSnapshot[];
  activeBursts: number;
  luminance: number;
  scatterColor: THREE.Color;
  scatterMax: number;
  frameId: number;
}

const BURST_POOL_SIZE = 128;
const _burstPool: BurstSnapshot[] = Array.from({ length: BURST_POOL_SIZE }, () => ({
  id: '', effectId: '', x: 0, y: 0, z: 0, color: '#ffffff', caliber: 4,
  energy: 0, intensity: 0, phase: 'lift', breakTime: 0, burstElapsed: 0, isFresh: false,
}));
const _snapshots: BurstSnapshot[] = [];
const _illuminatingBursts: BurstSnapshot[] = [];
const _freshBursts: BurstSnapshot[] = [];
const _scatterColor = new THREE.Color();
const _scatterTemp = new THREE.Color();
let _frameId = 0;
let _previousScanTime: number | null = null;
let _activeBurstScan: ActiveBurstScanResult = {
  snapshots: _snapshots,
  illuminatingBursts: _illuminatingBursts,
  freshBursts: _freshBursts,
  activeBursts: 0,
  luminance: 0,
  scatterColor: _scatterColor,
  scatterMax: 0,
  frameId: 0,
};
export function getActiveBurstScan() { return _activeBurstScan; }

export function resolveBurstPhase(burstElapsed: number): BurstPhase {
  if (burstElapsed < 0) return 'lift';
  if (burstElapsed < 0.3) return 'break';
  return 'decay';
}

function resolveItemPlacement(item: TimelineItem): {
  position: { x: number; y: number; z: number };
  heading: number;
  pitch: number;
} {
  if (!item.positionId) {
    return {
      position: item.position,
      heading: item.cueHeading ?? 0,
      pitch: item.cuePitch ?? 85,
    };
  }
  const linked = useProjectStore.getState().positions.find(position => position.id === item.positionId);
  return {
    position: linked ?? item.position,
    heading: item.cueHeading ?? linked?.heading ?? 0,
    pitch: item.cuePitch ?? linked?.pitch ?? 85,
  };
}

export function runActiveBurstScan(): ActiveBurstScanResult {
  const { timelineItems, currentTime } = useProjectStore.getState();
  const effectScale = useSceneStore.getState().settings.effectScale;
  _snapshots.length = 0;
  _illuminatingBursts.length = 0;
  _freshBursts.length = 0;
  _scatterColor.setRGB(0, 0, 0);
  let activeBursts = 0;
  let luminance = 0;
  let scatterMax = 0;
  let poolIndex = 0;

  for (let i = 0; i < timelineItems.length && poolIndex < _burstPool.length; i++) {
    const item = timelineItems[i];
    const elapsed = currentTime - item.startTime;
    if (elapsed < 0) continue;

    const baseEffect = getEffectById(item.effectId);
    const effect = baseEffect ? applyCueOverrides(baseEffect, item) : baseEffect;
    const isFirework = !!effect && effect.type === 'firework';
    if (!isFirework || !effect) continue;
    const caliber = effect?.caliber || 4;
    const partType = (effect.partType || 'shell') as FinalePartType;
    const isAerial = partType === 'shell' || partType === 'single_shot' || partType === 'rocket';
    if (!isAerial) continue;
    const prefire = getTypedPrefire(partType, caliber, effect.prefire);
    const burstElapsed = elapsed - prefire;
    if (burstElapsed > 2.0) continue;

    const phase = resolveBurstPhase(burstElapsed);
    const intensity = burstElapsed < 0 ? 0
      : burstElapsed < 0.3 ? 1 - burstElapsed / 0.3
      : Math.max(0, 1 - (burstElapsed - 0.3) / 1.7) * 0.22;
    const energy = Math.min(1.5, 0.35 + caliber / 12);
    const breakTime = item.startTime + prefire;
    const crossedBreak = burstElapsed >= 0 && (
      _previousScanTime === null
        ? burstElapsed < 0.05
        : _previousScanTime < breakTime && currentTime >= breakTime
    );
    const placement = resolveItemPlacement(item);
    const axis = resolveLaunchAxis(
      placement.heading,
      placement.pitch,
      effect.angleOffset || 0,
      40,
    );
    const breakDistance = (effect.breakHeightMeters ?? getBreakHeight(caliber)) * effectScale;
    const snapshot = _burstPool[poolIndex++];
    snapshot.id = item.id;
    snapshot.effectId = effect.id;
    snapshot.x = placement.position.x + axis.x * breakDistance;
    snapshot.y = placement.position.y + axis.y * breakDistance;
    snapshot.z = placement.position.z + axis.z * breakDistance;
    snapshot.color = effect.color;
    snapshot.caliber = caliber;
    snapshot.energy = energy;
    snapshot.intensity = intensity;
    snapshot.phase = phase;
    snapshot.breakTime = breakTime;
    snapshot.burstElapsed = burstElapsed;
    snapshot.isFresh = crossedBreak;
    _snapshots.push(snapshot);

    if (phase === 'lift') continue;
    _illuminatingBursts.push(snapshot);

    activeBursts++;
    luminance += intensity * energy * 1.5;
    if (crossedBreak) _freshBursts.push(snapshot);

    if (burstElapsed < 0.3) {
      const scatterIntensity = 0.4 * intensity;
      _scatterColor.add(_scatterTemp.set(effect.color).multiplyScalar(Math.min(scatterIntensity * 0.3, 0.15)));
      scatterMax = Math.max(scatterMax, scatterIntensity);
    }
  }

  _frameId++;
  _activeBurstScan.activeBursts = activeBursts;
  _activeBurstScan.luminance = luminance;
  _activeBurstScan.scatterMax = scatterMax;
  _activeBurstScan.frameId = _frameId;
  _activeBurstCount = activeBursts;
  _previousScanTime = currentTime;
  return _activeBurstScan;
}

/** Test/reset hook; also prevents stale break crossings after a scene unload. */
export function resetActiveBurstScan(): void {
  _snapshots.length = 0;
  _illuminatingBursts.length = 0;
  _freshBursts.length = 0;
  _scatterColor.setRGB(0, 0, 0);
  _previousScanTime = null;
  _activeBurstCount = 0;
  _activeBurstScan.activeBursts = 0;
  _activeBurstScan.luminance = 0;
  _activeBurstScan.scatterMax = 0;
}

// ═══ PyroChem: map hex colors → real chemical compounds (cached) ═══
const _hexToCompoundCache = new Map<string, ChemicalCompound>();
const _hexTempColor = new THREE.Color();
const _hexTempHSL = { h: 0, s: 0, l: 0 };

export function hexToCompound(hexColor: string): ChemicalCompound {
  const cached = _hexToCompoundCache.get(hexColor);
  if (cached) return cached;

  _hexTempColor.set(hexColor);
  _hexTempColor.getHSL(_hexTempHSL);
  const h = _hexTempHSL.h * 360;

  let result: ChemicalCompound;
  if (_hexTempHSL.l > 0.85) result = getCompound('magnesium');
  else if (_hexTempHSL.l > 0.7 && _hexTempHSL.s < 0.2) result = getCompound('titanium');
  else if (h >= 0 && h < 30) result = getCompound('strontium');
  else if (h >= 30 && h < 55) result = getCompound('iron');
  else if (h >= 55 && h < 75) result = getCompound('sodium');
  else if (h >= 75 && h < 170) result = getCompound('barium');
  else if (h >= 170 && h < 260) result = getCompound('copper');
  else if (h >= 260 && h < 310) result = getCompound('strontium');
  else if (h >= 310 && h < 345) result = getCompound('strontium');
  else result = getCompound('charcoal');

  _hexToCompoundCache.set(hexColor, result);
  return result;
}

// ═══ EFFECT_LIBRARY indexed Map — delegated to src/data/effectLibraryMap ═══
export const getEffectById = getEffectByIdFromMap;

// ═══ Pre-allocated math objects for quaternion composition ═══
export const _posQuat = new THREE.Quaternion();
export const _effQuat = new THREE.Quaternion();
export const _pitchQuat = new THREE.Quaternion();
export const _posEuler = new THREE.Euler();
export const _effEuler = new THREE.Euler();
export const _launchDir = new THREE.Vector3();
export const _pitchAxis = new THREE.Vector3();

// ═══ Shared state refs for cross-module communication ═══
export let _skyScatterUniforms: { uExplosionScatter: { value: THREE.Color }; uScatterIntensity: { value: number } } | null = null;
export function setSkyScatterUniforms(u: typeof _skyScatterUniforms) { _skyScatterUniforms = u; }
export function getSkyScatterUniforms() { return _skyScatterUniforms; }

export let _adaptiveExposure = 1.2;
export function setAdaptiveExposureValue(v: number) { _adaptiveExposure = v; }
export function getAdaptiveExposure() { return _adaptiveExposure; }

// ═══ Wind helper (turbulent wind field) ═══
import { windField, type WindParticleType } from '@/core/engine/windField';

export function getWindForce(particleType: WindParticleType = 'ember', posY = 50): [number, number, number] {
  const { wind } = useProjectStore.getState();
  if (!wind.enabled) return [0, 0, 0];

  // Sync wind field config from project store
  windField.setConfig({
    baseSpeed: wind.speed,
    directionDeg: wind.direction,
    gustMax: wind.gustStrength * 3,
    turbulenceIntensity: 0.3,
  });

  return windField.sample(0, posY, 0, particleType);
}

/**
 * Sample wind at a specific world position (for trail curvature).
 */
export function getWindAtPosition(x: number, y: number, z: number, particleType: WindParticleType = 'ember'): [number, number, number] {
  const { wind } = useProjectStore.getState();
  if (!wind.enabled) return [0, 0, 0];

  windField.setConfig({
    baseSpeed: wind.speed,
    directionDeg: wind.direction,
    gustMax: wind.gustStrength * 3,
    turbulenceIntensity: 0.3,
  });

  return windField.sample(x, y, z, particleType);
}

// ═══ Camera presets ═══
import { Camera, Eye, Video, Plane, Users, Crosshair, UserRound, Grid3x3, Car } from 'lucide-react';

export const CAMERA_PRESETS = [
  { id: 'free', label: 'Free', icon: Eye, position: [0, 15, 150] as [number, number, number], target: [0, 5, 0] as [number, number, number] },
  // ── UE5-inspired modes ──
  { id: 'first-person', label: '1st Person', icon: Crosshair, position: [0, 1.7, 200] as [number, number, number], target: [0, 30, 0] as [number, number, number] },
  { id: 'third-person', label: '3rd Person', icon: UserRound, position: [0, 8, 1200] as [number, number, number], target: [0, 6, 1190] as [number, number, number] },
  { id: 'top-down', label: 'Top Down', icon: Grid3x3, position: [0, 4000, 0.1] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
  { id: 'vehicle', label: 'Flythrough', icon: Car, position: [-2000, 50, 3000] as [number, number, number], target: [0, 200, 0] as [number, number, number] },
  // ── Classic presets ──
  { id: 'satellite', label: 'Satellite', icon: Plane, position: [0, 6000, 0.1] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
  { id: 'audience', label: 'Plateia', icon: Users, position: [0, 6, 2500] as [number, number, number], target: [0, 300, 0] as [number, number, number] },
  { id: 'front', label: 'Front', icon: Users, position: [0, 6, 3000] as [number, number, number], target: [0, 400, 0] as [number, number, number] },
  { id: 'side', label: 'Side', icon: Video, position: [3000, 250, 0] as [number, number, number], target: [0, 500, 0] as [number, number, number] },
  { id: 'back', label: 'Back', icon: Video, position: [0, 250, -2000] as [number, number, number], target: [0, 500, 0] as [number, number, number] },
  { id: 'aerial', label: 'Aerial 45°', icon: Plane, position: [0, 3000, 3000] as [number, number, number], target: [0, 300, 0] as [number, number, number] },
  { id: 'closeup', label: 'Close-up', icon: Camera, position: [150, 200, 750] as [number, number, number], target: [0, 500, 0] as [number, number, number] },
  { id: 'cinematic', label: 'Cinema', icon: Video, position: [-750, 8, 2250] as [number, number, number], target: [0, 400, 0] as [number, number, number] },
  { id: 'drone-follow', label: 'Drone POV', icon: Eye, position: [125, 900, 300] as [number, number, number], target: [0, 600, 0] as [number, number, number] },
  { id: 'vip', label: 'VIP Box', icon: Users, position: [500, 6, 2000] as [number, number, number], target: [0, 300, 0] as [number, number, number] },
] as const;

// ═══ WebGL Error Boundary ═══
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

export class WebGLErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; retryKey: number }> {
  state = { hasError: false, retryKey: 0 };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('WebGL unavailable:', error.message);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-surface-0 gap-3 p-8 text-center">
          <AlertTriangle className="w-10 h-10 text-yellow-500" />
          <h3 className="text-sm font-semibold text-foreground">3D Engine Unavailable</h3>
          <p className="text-xs text-muted-foreground max-w-md">
            WebGL could not be initialized. Try enabling hardware acceleration or use a different browser.
          </p>
          <button
            onClick={() => this.setState(s => ({ hasError: false, retryKey: s.retryKey + 1 }))}
            className="mt-2 px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-wider bg-card/80 backdrop-blur-md border border-border/30 text-muted-foreground hover:text-foreground hover:bg-card/90 transition-all"
          >
            ↻ Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Re-export GRAVITY
export const GRAVITY = -9.81;
