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
  if (points.length === 0) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sumY = 0;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    sumY += p.y ?? 0;
  }
  const target = new THREE.Vector3((minX + maxX) / 2, sumY / points.length, (minZ + maxZ) / 2);
  const radius = Math.max(MIN_RADIUS, Math.hypot(maxX - minX, maxZ - minZ) / 2);

  // Viewing direction: where the camera is now, seen from the target.
  const from = currentTarget ?? target;
  const dir = new THREE.Vector3().subVectors(camera.position, from);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0.4, 1);
  dir.normalize();
  const horizontal = Math.hypot(dir.x, dir.z);
  const azimuth = horizontal > 1e-4 ? Math.atan2(dir.x, dir.z) : 0;
  const elevation = horizontal > 1e-4
    ? THREE.MathUtils.clamp(Math.atan2(dir.y, horizontal), MIN_ELEVATION, MAX_ELEVATION)
    : DEFAULT_ELEVATION;

  // Distance that fits the bounding sphere in the narrower field of view.
  const vfov = THREE.MathUtils.degToRad(camera.fov || 60);
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * (camera.aspect || 1));
  const fov = Math.min(vfov, hfov);
  const distance = Math.max(25, (radius / Math.sin(fov / 2)) * 1.15);

  const position = new THREE.Vector3(
    target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
    target.y + Math.sin(elevation) * distance,
    target.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
  );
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
