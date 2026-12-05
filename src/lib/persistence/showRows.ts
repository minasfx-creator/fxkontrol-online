/**
 * Turns the editor's show into database rows and back.
 *
 * The editor names positions and cues with local ids ("pos-1733…"), but the
 * database keys them with UUIDs and links cues and trajectories to positions
 * by UUID. Each local id is mapped to a stable UUID derived from the project
 * and the id, so:
 *  - cues and trajectories keep their link to their position across saves
 *    and reloads;
 *  - every save writes the same keys, so rows can be upserted instead of
 *    deleted and re-inserted (deleting positions cascaded to trajectories).
 */
import type { Position, TimelineItem, Trajectory } from '@/types/projectTypes';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(id: string | null | undefined): id is string {
  return typeof id === 'string' && UUID_RE.test(id);
}

/** Name-based UUID (version 5 layout, SHA-1) of `${namespace}:${name}`. */
export async function stableUuid(namespace: string, name: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${namespace}:${name}`))).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Position fields stored in their own columns; the rest goes in `extra`. */
const POSITION_COLUMNS = new Set(['id', 'name', 'type', 'x', 'y', 'z', 'heading', 'pitch', 'roll', 'color']);
/** Cue fields stored in their own columns; everything else goes in `extra`. */
const TIMELINE_COLUMNS = new Set(['id', 'effectId', 'startTime', 'trackIndex', 'position', 'positionId', 'positionName', 'notes']);

function extraOf(obj: object, columns: Set<string>): Record<string, unknown> | null {
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (!columns.has(k) && v !== undefined) extra[k] = v;
  return Object.keys(extra).length ? extra : null;
}

export interface ShowRows {
  positions: Array<Record<string, unknown> & { id: string }>;
  timelineItems: Array<Record<string, unknown> & { id: string; extra: Record<string, unknown> | null }>;
  trajectories: Array<{ id: string; project_id: string; position_id: string; name: string }>;
  waypoints: Array<{ trajectory_id: string; x: number; y: number; z: number; time_seconds: number; sort_order: number }>;
  /** Trajectories left out because their position is gone. */
  skippedTrajectories: number;
}

export interface ShowInput {
  positions: Position[];
  timelineItems: TimelineItem[];
  trajectories: Trajectory[];
}

export async function showToRows(show: ShowInput, projectId: string, programming: (item: TimelineItem) => unknown): Promise<ShowRows> {
  const key = (id: string) => (isUuid(id) ? Promise.resolve(id) : stableUuid(projectId, id));
  const posKey = new Map<string, string>();
  for (const p of show.positions) posKey.set(p.id, await key(p.id));
  const mapPos = (id: string | undefined) => (id ? posKey.get(id) ?? null : null);

  const positions = show.positions.map((p, i) => ({
    id: posKey.get(p.id)!,
    project_id: projectId,
    name: p.name, type: p.type, x: p.x, y: p.y, z: p.z,
    heading: p.heading, pitch: p.pitch, roll: p.roll, color: p.color,
    sort_order: i,
    extra: extraOf(p, POSITION_COLUMNS),
  }));

  const timelineItems = [];
  for (const item of show.timelineItems) {
    const extra = extraOf(item, TIMELINE_COLUMNS);
    if (extra && Array.isArray(extra.positionIds)) {
      extra.positionIds = (extra.positionIds as string[]).map(id => mapPos(id) ?? id);
    }
    timelineItems.push({
      id: await key(item.id),
      project_id: projectId,
      effect_id: item.effectId,
      start_time: item.startTime,
      track_index: item.trackIndex,
      pos_x: item.position.x, pos_y: item.position.y, pos_z: item.position.z,
      // A link to a position that no longer exists would break the save.
      position_id: mapPos(item.positionId),
      position_name: item.positionName || null,
      notes: item.notes || null,
      extra,
      programming: programming(item),
    });
  }

  const trajectories: ShowRows['trajectories'] = [];
  const waypoints: ShowRows['waypoints'] = [];
  let skippedTrajectories = 0;
  for (const t of show.trajectories) {
    const positionId = mapPos(t.positionId);
    if (!positionId) { skippedTrajectories++; continue; }
    const id = await key(t.id);
    trajectories.push({ id, project_id: projectId, position_id: positionId, name: t.name });
    t.waypoints.forEach((w, i) => waypoints.push({
      trajectory_id: id, x: w.position.x, y: w.position.y, z: w.position.z, time_seconds: w.time, sort_order: i,
    }));
  }
  return { positions, timelineItems, trajectories, waypoints, skippedTrajectories };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- database rows */
export function rowsToShow(
  posRows: any[] | null | undefined,
  tlRows: any[] | null | undefined,
  trajRows: any[] | null | undefined,
  programmingFromJson: (json: unknown) => Partial<TimelineItem>,
): ShowInput {
  const positions: Position[] = (posRows ?? []).map(p => ({
    ...((p.extra ?? {}) as Partial<Position>),
    id: p.id, name: p.name, type: p.type, x: p.x, y: p.y, z: p.z,
    heading: p.heading, pitch: p.pitch, roll: p.roll, color: p.color,
  }));
  const timelineItems: TimelineItem[] = (tlRows ?? []).map(item => ({
    ...((item.extra ?? {}) as Partial<TimelineItem>),
    id: item.id,
    effectId: item.effect_id,
    startTime: item.start_time,
    trackIndex: item.track_index,
    position: { x: item.pos_x, y: item.pos_y, z: item.pos_z },
    positionId: item.position_id || undefined,
    positionName: item.position_name || undefined,
    notes: item.notes || undefined,
    ...programmingFromJson(item.programming),
  } as TimelineItem));
  const trajectories: Trajectory[] = (trajRows ?? []).map(t => ({
    id: t.id,
    positionId: t.position_id,
    name: t.name,
    waypoints: [...(t.waypoints ?? [])]
      .sort((a: any, b: any) => a.sort_order - b.sort_order)
      .map((w: any) => ({ id: w.id, position: { x: w.x, y: w.y, z: w.z }, time: w.time_seconds })),
  }));
  return { positions, timelineItems, trajectories };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
