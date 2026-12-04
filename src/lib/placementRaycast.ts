/**
 * placementRaycast — resolves where a tap in placement mode lands on the ground.
 *
 * On phones the default camera shows mostly sky, so a tap above the horizon
 * used to miss the ground plane and silently create nothing. This helper always
 * returns a usable ground point: the real intersection when the ray hits the
 * ground within `maxDistance`, otherwise the point at `maxDistance` along the
 * ray's horizontal direction (flagged as `clamped` so the UI can say so).
 */

export interface Vec3Like { x: number; y: number; z: number }

export interface GroundPlacement {
  x: number;
  z: number;
  /** True when the ray missed the ground (or hit it too far away) and was pulled in. */
  clamped: boolean;
}

/** Maximum horizontal placement distance from the camera, scaled with its height. */
export function placementMaxDistance(cameraHeight: number): number {
  const h = Number.isFinite(cameraHeight) ? Math.abs(cameraHeight) : 0;
  // A pyro site is rarely deeper than ~200 m from the operator's viewpoint;
  // larger caps sent near-horizon taps hundreds of metres away.
  return Math.min(200, Math.max(60, h * 6));
}

export function resolveGroundPlacement(
  origin: Vec3Like,
  direction: Vec3Like,
  groundY = 0,
  maxDistance = placementMaxDistance(origin.y - groundY),
): GroundPlacement | null {
  const values = [origin.x, origin.y, origin.z, direction.x, direction.y, direction.z, groundY, maxDistance];
  if (values.some(v => !Number.isFinite(v))) return null;

  const hLen = Math.hypot(direction.x, direction.z);

  // Ray pointing down towards the ground: real intersection.
  if (direction.y < -1e-6 && origin.y > groundY) {
    const t = (groundY - origin.y) / direction.y;
    const x = origin.x + direction.x * t;
    const z = origin.z + direction.z * t;
    const dist = Math.hypot(x - origin.x, z - origin.z);
    if (dist <= maxDistance) return { x: round1(x), z: round1(z), clamped: false };
  }

  // Looking straight up/down with no horizontal component: nothing sensible to do.
  if (hLen < 1e-6) {
    return direction.y < 0 ? { x: round1(origin.x), z: round1(origin.z), clamped: false } : null;
  }

  // Above the horizon (or too far): pull the point in along the horizontal heading.
  return {
    x: round1(origin.x + (direction.x / hLen) * maxDistance),
    z: round1(origin.z + (direction.z / hLen) * maxDistance),
    clamped: true,
  };
}

export interface TapCandidate {
  dx: number;
  dy: number;
  durationMs: number;
  pointerType: string;
  activePointers: number;
}

/** A tap is a short, nearly-stationary single-pointer press; anything else is an orbit/pinch gesture. */
export function isPlacementTap({ dx, dy, durationMs, pointerType, activePointers }: TapCandidate): boolean {
  if (activePointers > 1) return false;
  const slop = pointerType === 'mouse' ? 5 : 12;
  return Math.hypot(dx, dy) <= slop && durationMs <= 650;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export interface CameraView {
  position: [number, number, number];
  target: [number, number, number];
}

function centroid(points: readonly { x: number; z: number }[]): { x: number; z: number } {
  if (points.length === 0) return { x: 0, z: 0 };
  let x = 0, z = 0;
  for (const p of points) { x += p.x; z += p.z; }
  return { x: x / points.length, z: z / points.length };
}

/** Elevated view looking down at the site, so the ground fills a phone screen while placing. */
export function placementCameraView(points: readonly { x: number; z: number }[]): CameraView {
  const c = centroid(points);
  return { position: [c.x, 55, c.z + 75], target: [c.x, 0, c.z] };
}

/**
 * Audience-height view that frames typical break heights (≈ 60–110 m) above the
 * site while keeping the ground line visible above the desktop timeline, which
 * overlaps the lower part of the canvas.
 */
export function showCameraView(points: readonly { x: number; z: number }[]): CameraView {
  const c = centroid(points);
  return { position: [c.x, 12, c.z + 200], target: [c.x, 45, c.z] };
}
