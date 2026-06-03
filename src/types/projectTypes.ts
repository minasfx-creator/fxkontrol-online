/**
 * FXK Project Types — Pure type definitions for the project domain.
 * Extracted from useProjectStore for decoupling and tree-shaking.
 */

export interface DepthLayer {
  label: string;
  layer: 'foreground' | 'midground' | 'background';
  heightMultiplier: number;
  boundingBox?: { x: number; y: number; w: number; h: number };
}

export interface TimelineItem {
  id: string;
  effectId: string;
  startTime: number;
  trackIndex: number;
  position: { x: number; y: number; z: number };
  pan?: number;
  tilt?: number;
  spin?: number;
  chainRef?: string;
  chainGap?: number;
  chainRow?: number;
  positionName?: string;
  notes?: string;
  flightCount?: number;
  hazard?: string;
  rack?: number;
  tube?: number;
  section?: string;
  universe?: string;
  customField?: string;
  durationOverride?: number;
  positionId?: string;
  positionIds?: string[];
  cueHeading?: number;
  cuePitch?: number;
  /** Optional per-item color override (hex, e.g. '#ff8000'). */
  colorOverride?: string;
}

export type PositionType = 'pyro' | 'drone-pad' | 'light';

/**
 * Optional geo anchor for a Position. When present, it is the authoritative
 * source: `x,y,z` are derived (re-materialised) from `geo` whenever the scene
 * anchor changes. Plain `x,y,z` positions (no `geo`) remain untouched.
 */
export interface PositionGeo {
  lat: number;
  lng: number;
  /** Altitude above ground level in meters. If omitted, snap-to-terrain is used. */
  altAGL?: number;
}

export interface Position {
  id: string;
  name: string;
  type: PositionType;
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  color: string;
  section?: string;
  /** Geo-authoritative anchor (lat/lng). When set, `x,y,z` are derived from it. */
  geo?: PositionGeo;
  /** Heading derives from audience azimuth when true. */
  audienceFacing?: boolean;
  /** True when `y` came from a terrain raycast (not user input). */
  snappedToTerrain?: boolean;
}

export interface BezierHandle {
  x: number;
  y: number;
  z: number;
}

export interface Waypoint {
  id: string;
  position: { x: number; y: number; z: number };
  time: number;
  controlIn?: BezierHandle;
  controlOut?: BezierHandle;
  maxSpeed?: number;
}

export interface Trajectory {
  id: string;
  positionId: string;
  waypoints: Waypoint[];
  name: string;
}

export type EditorMode = 'select' | 'add-pyro' | 'add-drone' | 'add-waypoint' | 'adjust-angles';
export type SelectionMode = 'positions' | 'events' | 'both';

export interface DroneFormation {
  id: string;
  formationType: string;
  droneCount: number;
  height: number;
  radius: number;
  spacing: number;
  rotation: number;
  startTime: number;
  transitionDuration: number;
  holdDuration: number;
  color: string;
  endColor?: string;
  colorTransition?: 'instant' | 'linear' | 'pulse' | 'rainbow' | 'wave' | 'rgb_cycle' | 'cascade' | 'sparkle';
  /** HDR multiplier for the main LED halo. Default 3.5 */
  ledIntensity?: number;
  /** LED pulse frequency in Hz. 0 = static. Default 0 */
  ledPulseFreq?: number;
  points: { x: number; z: number }[];
}

export interface CueMarker {
  id: string;
  time: number;
  label: string;
  color: string;
}

export interface CameraKeyframe {
  id: string;
  time: number;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

export interface WindSettings {
  enabled: boolean;
  direction: number;
  speed: number;
  gustStrength: number;
}
