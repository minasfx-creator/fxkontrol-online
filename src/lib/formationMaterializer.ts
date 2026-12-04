/**
 * Formation Materializer (v2)
 * Converts abstract formation definitions into concrete drone pads + trajectories.
 *
 * v2 highlights:
 *  - Honors per-formation `orientation` ('horizontal' | 'vertical' | tilted)
 *    so text/heart/image/video/model formations stand UP facing the audience.
 *  - Nearest-neighbour pad↔point assignment (greedy, O(N²)) eliminates the
 *    long diagonal crossings of the legacy index-based pairing.
 *  - Bézier control handles scale with travel distance and respect the
 *    actual takeoff vector instead of a fixed vertical kink.
 *  - Pad reuse is non-destructive: when count grows we keep existing pads
 *    and only mint the delta.
 */
import type { Position, Trajectory, Waypoint, DroneFormation } from '@/types/projectTypes';
import { mapFormationPoint, defaultOrientationFor } from './formationOrientation';

/** Generate a square grid of ground positions centered at origin */
export function generateLaunchGrid(
  count: number,
  spacing: number = 2.5,
): { x: number; z: number }[] {
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const offsetX = ((cols - 1) * spacing) / 2;
  const offsetZ = ((rows - 1) * spacing) / 2;
  const points: { x: number; z: number }[] = [];
  for (let r = 0; r < rows && points.length < count; r++) {
    for (let c = 0; c < cols && points.length < count; c++) {
      points.push({
        x: c * spacing - offsetX,
        z: r * spacing - offsetZ,
      });
    }
  }
  return points;
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface MaterializedFormation {
  positions: Position[];
  trajectories: Trajectory[];
}

/**
 * Greedy nearest-neighbour assignment: returns assignment[padIdx] = pointIdx.
 * O(N²) but cache-friendly; good enough up to ~2000 drones (~4M ops).
 * Far simpler than Hungarian and removes the bulk of trajectory crossings.
 */
function greedyAssign(
  pads: { x: number; z: number }[],
  worldPts: { x: number; y: number; z: number }[],
): number[] {
  const N = Math.min(pads.length, worldPts.length);
  const taken = new Uint8Array(N);
  const out = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    let bestJ = -1;
    let bestD = Infinity;
    const px = pads[i].x;
    const pz = pads[i].z;
    for (let j = 0; j < N; j++) {
      if (taken[j]) continue;
      const dx = worldPts[j].x - px;
      const dz = worldPts[j].z - pz;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; bestJ = j; }
    }
    if (bestJ < 0) bestJ = i;
    taken[bestJ] = 1;
    out[i] = bestJ;
  }
  return Array.from(out);
}

/**
 * Materialize a DroneFormation into concrete drone pads and trajectories.
 */
export function materializeFormation(
  formation: DroneFormation,
  formationIndex: number = 0,
  existingPadIds?: string[],
): MaterializedFormation {
  const count = formation.droneCount;
  const launchGrid = generateLaunchGrid(count);
  const orientation = formation.orientation ?? defaultOrientationFor(formation.formationType);

  // Resolve every formation point to world coordinates first.
  const worldPts = new Array(count).fill(null).map((_, i) => {
    const p = formation.points[i] || { x: 0, z: 0 };
    return mapFormationPoint(p.x, p.z, formation.height, orientation);
  });

  // Nearest-neighbour pairing: pads.map(i => worldPts[assignment[i]])
  const assignment = greedyAssign(launchGrid, worldPts);

  const positions: Position[] = [];
  const trajectories: Trajectory[] = [];

  for (let i = 0; i < count; i++) {
    const padId = existingPadIds?.[i] || `pad-${uid()}-${i}`;
    const groundPt = launchGrid[i] || { x: 0, z: 0 };
    const formPt = worldPts[assignment[i]];

    // Create pad if we don't have an existing one for this index
    if (!existingPadIds || !existingPadIds[i]) {
      positions.push({
        id: padId,
        name: `D${String(i + 1).padStart(3, '0')}`,
        type: 'drone-pad',
        x: groundPt.x,
        y: 0,
        z: groundPt.z,
        heading: 0,
        pitch: 0,
        roll: 0,
        color: formation.color,
      });
    }

    // Dynamic Bézier handles: scale with travel distance + aligned to motion vector.
    const dx = formPt.x - groundPt.x;
    const dy = formPt.y - 0.1;
    const dz = formPt.z - groundPt.z;
    const travel = Math.sqrt(dx * dx + dy * dy + dz * dz);
    // Handle magnitude: 25% of travel, but at least 1.5m so short hops still arc.
    const hMag = Math.max(1.5, travel * 0.25);
    // Takeoff handle points UP (positive Y) for a clean vertical liftoff.
    const ctrlOut = { x: 0, y: hMag, z: 0 };
    // Arrival handle points back along the inverse motion vector (slows in).
    const inv = travel > 0.001 ? { x: -dx / travel, y: -dy / travel, z: -dz / travel } : { x: 0, y: -1, z: 0 };
    const ctrlIn = { x: inv.x * hMag, y: inv.y * hMag, z: inv.z * hMag };

    const trajId = `traj-${uid()}-${i}`;
    const waypoints: Waypoint[] = [
      {
        id: `wp-${uid()}-takeoff`,
        position: { x: groundPt.x, y: 0.1, z: groundPt.z },
        time: formation.startTime,
      },
      {
        id: `wp-${uid()}-form`,
        position: { x: formPt.x, y: formPt.y, z: formPt.z },
        time: formation.startTime + formation.transitionDuration,
        controlIn: ctrlIn,
        controlOut: ctrlOut,
      },
      {
        id: `wp-${uid()}-hold`,
        position: { x: formPt.x, y: formPt.y, z: formPt.z },
        time: formation.startTime + formation.transitionDuration + formation.holdDuration,
      },
    ];

    trajectories.push({
      id: trajId,
      positionId: padId,
      waypoints,
      name: `D${String(i + 1).padStart(3, '0')} Traj`,
    });
  }

  return { positions, trajectories };
}
