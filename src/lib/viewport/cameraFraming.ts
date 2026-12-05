/**
 * Camera helpers for the editor viewport.
 *
 *  - frameView: a camera position and target that fit a set of positions on
 *    screen, keeping the current viewing direction.
 *  - anchorPivot: puts the orbit pivot on the view axis at the depth of what
 *    the operator is looking at, without moving the view. Orbiting and
 *    panning then act on the show instead of on a pivot left far away, which
 *    is what made a small drag throw the camera across the world.
 */
import * as THREE from 'three';

export interface FramePoint { x: number; y?: number; z: number }

const MIN_RADIUS = 15;
const MIN_ELEVATION = THREE.MathUtils.degToRad(14);
const MAX_ELEVATION = THREE.MathUtils.degToRad(55);
const DEFAULT_ELEVATION = THREE.MathUtils.degToRad(24);

export function frameView(
  points: FramePoint[],
  camera: THREE.PerspectiveCamera,
  currentTarget?: THREE.Vector3,
): { position: THREE.Vector3; target: THREE.Vector3 } | null {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of points) {
    const y = p.y ?? 0;
    // Ignore malformed display coordinates, not the entire valid selection.
    if (![p.x, y, p.z].every(Number.isFinite)) continue;
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  if (minX === Infinity) return null;
  const target = new THREE.Vector3(minX / 2 + maxX / 2, minY / 2 + maxY / 2, minZ / 2 + maxZ / 2);
  // Fit all three dimensions, not just the ground footprint.
  const radius = Math.max(MIN_RADIUS, Math.hypot(maxX / 2 - minX / 2, maxY / 2 - minY / 2, maxZ / 2 - minZ / 2));

  // Viewing direction: where the camera is now, seen from the target.
  const from = currentTarget ?? target;
  const dir = new THREE.Vector3().subVectors(camera.position, from);
  if (![dir.x, dir.y, dir.z].every(Number.isFinite) || dir.lengthSq() < 1e-6) dir.set(0, 0.4, 1);
  dir.normalize();
  const horizontal = Math.hypot(dir.x, dir.z);
  const azimuth = horizontal > 1e-4 ? Math.atan2(dir.x, dir.z) : 0;
  const elevation = horizontal > 1e-4
    ? THREE.MathUtils.clamp(Math.atan2(dir.y, horizontal), MIN_ELEVATION, MAX_ELEVATION)
    : DEFAULT_ELEVATION;

  // Distance that fits the bounding sphere in the narrower field of view.
  const effectiveFov = typeof camera.getEffectiveFOV === 'function' ? camera.getEffectiveFOV() : camera.fov;
  const vfov = THREE.MathUtils.degToRad(Number.isFinite(effectiveFov) && effectiveFov > 0 ? Math.min(179, effectiveFov) : 60);
  const aspect = Number.isFinite(camera.aspect) && camera.aspect > 0 ? camera.aspect : 1;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
  const fov = Math.min(vfov, hfov);
  const distance = Math.max(25, (radius / Math.sin(fov / 2)) * 1.15);

  const position = new THREE.Vector3(
    target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
    target.y + Math.sin(elevation) * distance,
    target.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
  );
  if (![position.x, position.y, position.z].every(Number.isFinite)) return null;
  return { position, target };
}

const _forward = new THREE.Vector3();

/**
 * Re-anchors the orbit pivot on the view axis. The target only slides along
 * the line of sight, so the picture does not move when the drag starts.
 */
export function anchorPivot(
  camera: THREE.Camera,
  controls: { target: THREE.Vector3 } | null | undefined,
  groundY = 0,
  maxDistance = 5000,
): void {
  if (!controls) return;
  camera.getWorldDirection(_forward);
  let depth: number | null = null;
  if (_forward.y < -0.02) {
    // Looking down: pivot on the ground at the centre of the view.
    const t = (groundY - camera.position.y) / _forward.y;
    if (t > 1 && t < maxDistance) depth = t;
  }
  if (depth === null) {
    // Looking at the horizon or the sky: keep the pivot's distance, within reason.
    depth = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target), 30, 800);
  }
  controls.target.copy(camera.position).addScaledVector(_forward, depth);
}

/** Camera transitions finish only when both position and aim have arrived. */
export function hasCameraReachedView(
  position: THREE.Vector3,
  target: THREE.Vector3,
  desiredPosition: THREE.Vector3,
  desiredTarget: THREE.Vector3,
  tolerance = 0.1,
): boolean {
  return position.distanceTo(desiredPosition) < tolerance &&
    target.distanceTo(desiredTarget) < tolerance;
}
