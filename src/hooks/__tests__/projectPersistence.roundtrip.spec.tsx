/**
 * Save → open round trip of useProjectPersistence against an in-memory
 * database with the real constraints: uuid keys, uuid position links,
 * trajectories cascading from positions, and no `extra` column on positions.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const db: Record<string, Row[]> = { projects: [], positions: [], timeline_items: [], trajectories: [], waypoints: [] };
const COLUMNS: Record<string, string[] | null> = {
  positions: ['id', 'project_id', 'name', 'type', 'x', 'y', 'z', 'heading', 'pitch', 'roll', 'color', 'sort_order'],
  projects: null, timeline_items: null, trajectories: null, waypoints: null,
};
let seq = 0;
const newId = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

function check(table: string, row: Row) {
  const cols = COLUMNS[table];
  if (cols) for (const k of Object.keys(row)) if (!cols.includes(k)) return { code: 'PGRST204', message: `Could not find the '${k}' column` };
  for (const k of ['id', 'position_id', 'project_id', 'trajectory_id']) {
    if (row[k] != null && !UUID.test(row[k])) return { code: '22P02', message: `invalid input syntax for type uuid: "${row[k]}"` };
  }
  return null;
}
function cascadeDelete(table: string, ids: string[]) {
  db[table] = db[table].filter(r => !ids.includes(r.id));
  if (table === 'positions') {
    db.timeline_items.forEach(r => { if (ids.includes(r.position_id)) r.position_id = null; });
    cascadeDelete('trajectories', db.trajectories.filter(t => ids.includes(t.position_id)).map(t => t.id));
  }
  if (table === 'trajectories') db.waypoints = db.waypoints.filter(w => !ids.includes(w.trajectory_id));
}

function from(table: string) {
  const filters: Array<(r: Row) => boolean> = [];
  let op: 'select' | 'delete' | 'update' = 'select';
  let patch: Row = {};
  let embedWaypoints = false;
  let single = false;
  const run = () => {
    const rows = db[table].filter(r => filters.every(f => f(r)));
    if (op === 'delete') { cascadeDelete(table, rows.map(r => r.id)); return { data: null, error: null }; }
    if (op === 'update') { rows.forEach(r => Object.assign(r, patch)); return { data: null, error: null }; }
    let data: Row[] | Row = rows.map(r => ({ ...r, ...(embedWaypoints ? { waypoints: db.waypoints.filter(w => w.trajectory_id === r.id) } : {}) }));
    if (single) data = data[0];
    return { data, error: null };
  };
  const q: Row = {
    select: (s = '*') => { embedWaypoints = s.includes('waypoints'); return q; },
    eq: (k: string, v: unknown) => { filters.push(r => r[k] === v); return q; },
    in: (k: string, vs: unknown[]) => { filters.push(r => vs.includes(r[k])); return q; },
    order: () => q,
    single: () => { single = true; return q; },
    delete: () => { op = 'delete'; return q; },
    update: (p: Row) => { op = 'update'; patch = p; return q; },
    insert: (rows: Row | Row[]) => {
      const list = (Array.isArray(rows) ? rows : [rows]).map(r => ({ id: r.id ?? newId(), ...r }));
      for (const r of list) { const e = check(table, r); if (e) return Object.assign(Promise.resolve({ data: null, error: e }), { select: () => ({ single: () => Promise.resolve({ data: null, error: e }) }) }); }
      db[table].push(...list);
      const res = { data: list, error: null };
      return Object.assign(Promise.resolve(res), { select: () => ({ single: () => Promise.resolve({ data: list[0], error: null }) }) });
    },
    upsert: (rows: Row[]) => {
      for (const r of rows) { const e = check(table, r); if (e) return Promise.resolve({ data: null, error: e }); }
      for (const r of rows) {
        const i = db[table].findIndex(x => x.id === r.id);
        if (i >= 0) db[table][i] = { ...db[table][i], ...r }; else db[table].push({ ...r });
      }
      return Promise.resolve({ data: null, error: null });
    },
    then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
  };
  return q;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (t: string) => from(t),
    storage: { from: () => ({ createSignedUrl: (p: string) => Promise.resolve({ data: { signedUrl: `https://x.supabase.co/storage/v1/object/sign/audio/${p}?token=new` }, error: null }) }) },
  },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }) }));
const toasts: string[] = [];
vi.mock('sonner', () => ({ toast: { error: (m: string) => toasts.push('E:' + m), warning: (m: string) => toasts.push('W:' + m), success: vi.fn(), info: vi.fn() } }));

import { useProjectPersistence } from '../useProjectPersistence';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoStore } from '@/store/useUndoStore';
import type { Position, TimelineItem } from '@/types/projectTypes';

const pos = (id: string, x: number, extra: Partial<Position> = {}): Position =>
  ({ id, name: id, type: 'pyro', x, y: 0, z: 0, heading: 0, pitch: 90, roll: 0, color: '#f60', ...extra });

function openShow(positions: Position[], items: TimelineItem[], audioUrl: string | null = null) {
  useProjectStore.getState().replaceShow({
    projectId: null, projectName: 'Show', duration: 90, audioUrl, bpm: 120, playbackSpeed: 1,
    positions, timelineItems: items,
    trajectories: [{ id: 'traj-1', positionId: 'pos-a', name: 'T', waypoints: [{ id: 'w', position: { x: 0, y: 10, z: 0 }, time: 1 }] }],
  });
}

describe('project save / open round trip', () => {
  beforeEach(() => { for (const k of Object.keys(db)) db[k] = []; toasts.length = 0; });

  it('saves cues linked to positions and reopens the same show', async () => {
    const { result } = renderHook(() => useProjectPersistence());
    openShow(
      [pos('pos-a', 1), pos('pos-b', 2, { fountain: { kind: 'v', maxHeight: 9 } })],
      [{ id: 'tl-1', effectId: 'fx', startTime: 4, trackIndex: 0, position: { x: 2, y: 0, z: 0 }, positionId: 'pos-b' } as TimelineItem],
      'https://x.supabase.co/storage/v1/object/sign/audio/u/song.mp3?token=old',
    );
    let ok = false;
    await act(async () => { ok = await result.current.saveProject(); });
    expect(toasts.filter(t => t.startsWith('E:'))).toEqual([]);
    expect(ok).toBe(true);
    expect(db.timeline_items).toHaveLength(1);
    expect(db.trajectories).toHaveLength(1);
    expect(db.projects[0].audio_url).toBe('storage:audio/u/song.mp3');
    // positions.extra missing in this database: saved without it, told once
    expect(toasts.filter(t => t.startsWith('W:'))).toHaveLength(1);

    // Save twice: no duplicates, trajectories survive.
    await act(async () => { await result.current.saveProject(); });
    expect(db.positions).toHaveLength(2);
    expect(db.trajectories).toHaveLength(1);
    expect(db.waypoints).toHaveLength(1);

    // Another show is open with an undo step; opening the saved one replaces it.
    const id = useProjectStore.getState().projectId!;
    openShow([pos('pos-z', 9)], []);
    useUndoStore.getState().checkpoint('Editar');
    await act(async () => { await result.current.loadProject(id); });
    const s = useProjectStore.getState();
    expect(s.positions).toHaveLength(2);
    expect(s.positions.some(p => p.id === 'pos-z')).toBe(false);
    expect(s.timelineItems[0].positionId).toBe(s.positions[1].id);
    expect(s.trajectories[0].positionId).toBe(s.positions[0].id);
    expect(s.audioUrl).toContain('token=new');
    expect(useUndoStore.getState().canUndo).toBe(false);
  });

  it('removing a position on the next save removes only it', async () => {
    const { result } = renderHook(() => useProjectPersistence());
    openShow([pos('pos-a', 1), pos('pos-b', 2)], []);
    await act(async () => { await result.current.saveProject(); });
    useProjectStore.getState().removePosition('pos-b');
    await act(async () => { await result.current.saveProject(); });
    expect(db.positions.map(p => p.name)).toEqual(['pos-a']);
    expect(db.trajectories).toHaveLength(1);
  });

  it('a failed load leaves the open show untouched', async () => {
    const { result } = renderHook(() => useProjectPersistence());
    openShow([pos('pos-a', 1)], []);
    let ok = true;
    await act(async () => { ok = await result.current.loadProject('22222222-2222-4222-8222-222222222222'); });
    expect(ok).toBe(false);
    expect(useProjectStore.getState().positions.map(p => p.id)).toEqual(['pos-a']);
  });
});
