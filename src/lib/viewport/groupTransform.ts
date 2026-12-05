/**
 * Pure helpers behind the position gizmo: moving or turning a whole
 * selection about its centre, and refusing values that would corrupt a show
 * (NaN, Infinity) whatever the input device or snapping produced.
 */
export interface GroupPoint { id: string; x: number; y: number; z: number; heading: number; pitch: number }
export type PointUpdate = { id: string } & Partial<Omit<GroupPoint, 'id'>>;

export function centroid(points: readonly GroupPoint[]): { x: number; y: number; z: number } {
  if (points.length === 0) return { x: 0, y: 0, z: 0 };
  let x = 0, y = 0, z = 0;
  for (const p of points) { x += p.x; y += p.y || 0; z += p.z; }
  return { x: x / points.length, y: y / points.length, z: z / points.length };
}

const round = (v: number, step: number) => Math.round(v / step) * step;
const clean = (v: number, step: number) => Number(round(v, step).toFixed(6));

/** Heading in [-180, 180). */
export function normalizeHeading(deg: number): number {
  return ((deg + 180) % 360 + 360) % 360 - 180;
}

/** True when every number in the update is finite. */
export function isFiniteUpdate(u: PointUpdate): boolean {
  for (const k of ['x', 'y', 'z', 'heading', 'pitch'] as const) {
    const v = u[k];
    if (v !== undefined && !Number.isFinite(v)) return false;
  }
  return true;
}

/** Each point moved by the same offset, in centimetres. */
export function translateGroup(start: readonly GroupPoint[], dx: number, dy: number, dz: number): PointUpdate[] {
  if (![dx, dy, dz].every(Number.isFinite)) return [];
  return start.map(p => ({ id: p.id, x: clean(p.x + dx, 0.01), y: clean((p.y || 0) + dy, 0.01), z: clean(p.z + dz, 0.01) }));
}

/**
 * Each point turned about the vertical axis through `pivot` by `angleDeg`
 * (the same sense as a three.js rotation.y), and its heading turned with it,
 * so a rack of angled tubes keeps its fan when the whole rack is turned.
 */
export function rotateGroupY(start: readonly GroupPoint[], pivot: { x: number; z: number }, angleDeg: number): PointUpdate[] {
  if (!Number.isFinite(angleDeg)) return [];
  const a = (angleDeg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return start.map(p => {
    const ox = p.x - pivot.x, oz = p.z - pivot.z;
    return {
      id: p.id,
      x: clean(pivot.x + ox * c + oz * s, 0.01),
      z: clean(pivot.z - ox * s + oz * c, 0.01),
      heading: clean(normalizeHeading((p.heading || 0) + angleDeg), 0.1),
    };
  });
}
