// ============================================================
// formationOrientation.ts
// Canonical default orientation per formationType + math helpers
// for mapping local 2D formation points to world-space (x,y,z).
// ============================================================
import type { FormationOrientation } from '@/types/projectTypes';

/** Picture-like / glyph-like shapes default to a vertical wall (audience reads them upright). */
const VERTICAL_TYPES = new Set<string>([
  'text',
  'image-traced',
  'video-traced',
  'model-traced',
  'heart',
  'smiley',
  'pattern',
  'arrow',
  'crown',
  'anchor',
  'phoenix',
  'treble-clef',
  'butterfly',
  'star',
  'cross',
]);

export function defaultOrientationFor(formationType: string): FormationOrientation {
  return VERTICAL_TYPES.has(formationType) ? 'vertical' : 'horizontal';
}

export interface MaterializedPoint { x: number; y: number; z: number }

/**
 * Map a local 2D formation point (px, pz) → world (x, y, z).
 * `pz` is the local "vertical" axis on the formation plane: for vertical
 * orientations it becomes height above ground; for horizontal it stays as depth.
 */
export function mapFormationPoint(
  px: number,
  pz: number,
  altitude: number,
  orientation: FormationOrientation = 'horizontal',
): MaterializedPoint {
  if (orientation === 'horizontal') {
    return { x: px, y: altitude, z: pz };
  }
  let pitchDeg = 0;
  let yawDeg = 0;
  let depth = 0;
  if (orientation !== 'vertical') {
    pitchDeg = orientation.pitchDeg ?? 0;
    yawDeg = orientation.yawDeg ?? 0;
    depth = orientation.depth ?? 0;
  }
  // pitch: 0 = fully vertical wall, +90 = lying flat (horizontal)
  const pitchRad = (pitchDeg * Math.PI) / 180;
  const yawRad = (yawDeg * Math.PI) / 180;
  // Local plane: x stays x, pz lifts in Y (cos) and pushes in Z (sin).
  const lx = px;
  const ly = pz * Math.cos(pitchRad);
  const lz = pz * Math.sin(pitchRad) + depth;
  // Yaw around Y
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const wx = lx * cy + lz * sy;
  const wz = -lx * sy + lz * cy;
  return { x: wx, y: altitude + ly, z: wz };
}
