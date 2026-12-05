import { describe, it, expect } from 'vitest';
import { isUuid, rowsToShow, showToRows, stableUuid } from '../showRows';
import { audioStoragePath, audioToStore } from '../audioRef';
import type { Position, TimelineItem, Trajectory } from '@/types/projectTypes';

const PROJECT = '0b9f1f4e-4a7e-4d7b-9a51-3c8e2f1d0a11';
const pos = (id: string, extra: Partial<Position> = {}): Position =>
  ({ id, name: id, type: 'pyro', x: 1, y: 0, z: 2, heading: 10, pitch: 80, roll: 0, color: '#f60', ...extra });
const cue = (id: string, positionId?: string, extra: Partial<TimelineItem> = {}): TimelineItem =>
  ({ id, effectId: 'fx', startTime: 3, trackIndex: 0, position: { x: 1, y: 0, z: 2 }, positionId, ...extra } as TimelineItem);

describe('show ↔ database rows', () => {
  it('stable UUIDs: valid, deterministic, project-scoped', async () => {
    const a = await stableUuid(PROJECT, 'pos-1');
    expect(isUuid(a)).toBe(true);
    expect(await stableUuid(PROJECT, 'pos-1')).toBe(a);
    expect(await stableUuid('other', 'pos-1')).not.toBe(a);
    expect(isUuid('pos-1733-abc')).toBe(false);
  });

  it('gives local ids database keys and keeps every cue and trajectory linked', async () => {
    const positions = [pos('pos-a'), pos('pos-b', { fountain: { kind: 'x', maxHeight: 30 }, section: 'Lago' })];
    const items = [cue('tl-1', 'pos-a'), cue('tl-2', 'pos-b', { positionIds: ['pos-a', 'pos-b'], caliberOverrideMm: 75 } as Partial<TimelineItem>), cue('tl-3', 'gone')];
    const trajectories: Trajectory[] = [
      { id: 'traj-1', positionId: 'pos-a', name: 'T', waypoints: [{ id: 'w1', position: { x: 0, y: 5, z: 0 }, time: 0 }, { id: 'w2', position: { x: 1, y: 9, z: 0 }, time: 2 }] },
      { id: 'traj-2', positionId: 'gone', name: 'orphan', waypoints: [] },
    ];
    const rows = await showToRows({ positions, timelineItems: items, trajectories }, PROJECT, () => null);

    expect(rows.positions.every(r => isUuid(r.id))).toBe(true);
    expect(rows.timelineItems.every(r => isUuid(r.id))).toBe(true);
    const [pa, pb] = rows.positions.map(r => r.id);
    expect(rows.timelineItems[0].position_id).toBe(pa);
    expect(rows.timelineItems[1].extra?.positionIds).toEqual([pa, pb]);
    expect(rows.timelineItems[2].position_id).toBeNull(); // dangling link would break the insert
    expect(rows.positions[1].extra).toEqual({ fountain: { kind: 'x', maxHeight: 30 }, section: 'Lago' });
    expect(rows.trajectories).toHaveLength(1);
    expect(rows.trajectories[0].position_id).toBe(pa);
    expect(rows.skippedTrajectories).toBe(1);
    expect(rows.waypoints.map(w => [w.sort_order, w.y])).toEqual([[0, 5], [1, 9]]);

    // Same show saved again → same keys (upsert, no duplicates).
    const again = await showToRows({ positions, timelineItems: items, trajectories }, PROJECT, () => null);
    expect(again.positions.map(r => r.id)).toEqual(rows.positions.map(r => r.id));
  });

  it('reloads what was saved, links intact', async () => {
    const positions = [pos('pos-a'), pos('pos-b', { fountain: { kind: 'v', maxHeight: 12 } })];
    const items = [cue('tl-1', 'pos-b', { fireAddress: { module: 2, pin: 7 } } as Partial<TimelineItem>)];
    const trajectories: Trajectory[] = [{ id: 'traj-1', positionId: 'pos-a', name: 'T', waypoints: [{ id: 'w', position: { x: 0, y: 5, z: 0 }, time: 1 }] }];
    const rows = await showToRows({ positions, timelineItems: items, trajectories }, PROJECT, () => null);
    const trajRows = rows.trajectories.map(t => ({ ...t, waypoints: rows.waypoints.filter(w => w.trajectory_id === t.id).map((w, i) => ({ ...w, id: `w${i}` })) }));
    const back = rowsToShow(rows.positions, rows.timelineItems, trajRows, () => ({}));

    expect(back.positions.map(p => p.fountain)).toEqual([undefined, { kind: 'v', maxHeight: 12 }]);
    const posB = back.positions[1].id;
    expect(back.timelineItems[0].positionId).toBe(posB);
    expect((back.timelineItems[0] as unknown as { fireAddress: unknown }).fireAddress).toEqual({ module: 2, pin: 7 });
    expect(back.trajectories[0].positionId).toBe(back.positions[0].id);
    expect(back.trajectories[0].waypoints[0].position.y).toBe(5);

    // A reloaded show (UUID ids) keeps its keys on the next save.
    const resaved = await showToRows(back, PROJECT, () => null);
    expect(resaved.positions.map(r => r.id)).toEqual(back.positions.map(p => p.id));
  });
});

describe('project audio reference', () => {
  const signed = 'https://x.supabase.co/storage/v1/object/sign/audio/user%201/171_song.mp3?token=abc';
  it('stores the file, not the expiring link', () => {
    expect(audioStoragePath(signed)).toBe('user 1/171_song.mp3');
    expect(audioToStore(signed)).toBe('storage:audio/user 1/171_song.mp3');
    expect(audioStoragePath('storage:audio/user 1/171_song.mp3')).toBe('user 1/171_song.mp3');
  });
  it('never stores a local blob, keeps permanent URLs', () => {
    expect(audioToStore('blob:http://localhost/abc')).toBeUndefined();
    expect(audioToStore(null)).toBeNull();
    expect(audioToStore('https://cdn.example.com/a.mp3')).toBe('https://cdn.example.com/a.mp3');
  });
});
