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
  /** Shell/tube size chosen for this cue (inches); overrides the effect's default caliber. */
  caliberOverride?: number;
  positionId?: string;
  positionIds?: string[];
  cueHeading?: number;
  cuePitch?: number;
  /** Water-fountain cue parameters (ignored by pyro cues). */
  fountain?: FountainCueParams;
  /** Firing-system output wired to this cue (Endereçamento). Saved with the show. */
  fireAddress?: FireAddress;
  /** Per-cue programming: caliber in mm (overrides the effect). */
  caliberOverrideMm?: number;
  /** Per-cue programming: launch velocity in m/s (sets break height + lift time). */
  velocityOverride?: number;
  /** Per-cue programming: burn time in seconds. */
  burnTimeOverride?: number;
}

/** Where a cue is wired: module (field box), slat and pin on that slat. */
export interface FireAddress {
  module: number;
  slat: number;
  pin: number;
  /** Pins per slat of the module type when it was assigned, to number pins per module. */
  pinsPerSlat?: number;
  /** Kept when the addresses are re-assigned automatically. */
  locked?: boolean;
  firingSystem?: string;
  virtualSlat?: boolean;
  splitterBoxId?: string;
  rackId?: string;
}

/** Per-cue control of a choreographed water jet. */
export interface FountainCueParams {
  /** Fraction of the nozzle's maximum height (pump level), default 1. */
  heightScale?: number;
  /** Commanded lean of a tilting (X) nozzle, deg; + leans towards the line direction. */
  leanDeg?: number;
  /** Sway amplitude around the lean (deg) — e.g. the hourglass 8° ± 5°. */
  swingDeg?: number;
  /** Sway period (s). */
  swingPeriod?: number;
}

export type PositionType = 'pyro' | 'drone-pad' | 'light' | 'fountain';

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
  /** Water-fountain nozzle data (type 'fountain'). */
  fountain?: FountainNozzleInfo;
}

export interface FountainNozzleInfo {
  /** V = fixed vertical, X = tilting on a servo, central = tall single jet. */
  kind: 'v' | 'x' | 'central';
  /** Maximum jet height of this nozzle (m). */
  maxHeight: number;
  /** Unit number along the line (1 = outermost). */
  unit?: number;
  side?: 'L' | 'R' | 'C';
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

export type EditorMode = 'select' | 'add-pyro' | 'add-drone' | 'add-fountain' | 'add-waypoint' | 'adjust-angles';
export type SelectionMode = 'positions' | 'events' | 'both';

/**
 * Per-formation orientation hint. Backward-compatible: when absent, the
 * materializer falls back to 'horizontal' (legacy behaviour).
 *  - 'horizontal': points live on the XZ plane at altitude `height` (ground-parallel)
 *  - 'vertical':   points live on the XY plane (z drives world-Y, audience-facing wall)
 *  - tilted:       pitch around X (-90..+90, 0 = vertical), yaw around Y, depth in Z
 */
export type FormationOrientation =
  | 'horizontal'
  | 'vertical'
  | { pitchDeg: number; yawDeg?: number; depth?: number };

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
  /** 2D points in formation-local frame. Interpretation depends on `orientation`. */
  points: { x: number; z: number }[];
  /** Optional orientation hint (default: 'horizontal'). */
  orientation?: FormationOrientation;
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
