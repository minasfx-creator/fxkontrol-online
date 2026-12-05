import { describe, it, expect, beforeEach } from 'vitest';
import { useProjectStore } from '@/store/useProjectStore';
import { useTimelineHistory } from '@/store/useTimelineHistory';
import { useUndoStore } from '@/store/useUndoStore';
import type { Position } from '@/types/projectTypes';

const pos = (id: string): Position => ({ id, name: id, x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, type: 'pyro', color: '#f60' });
const show = (projectId: string, ids: string[]) => ({
  projectId, projectName: projectId, duration: 60, audioUrl: null, bpm: null, playbackSpeed: 1,
  positions: ids.map(pos), timelineItems: [], trajectories: [],
});

describe('switching projects', () => {
  beforeEach(() => {
    useProjectStore.getState().replaceShow(show('A', ['a1', 'a2']));
    useTimelineHistory.getState().clear();
  });

  it('opening a show replaces the open one (nothing merges)', () => {
    useProjectStore.getState().selectPosition('a1');
    useProjectStore.getState().replaceShow(show('B', ['b1']));
    const s = useProjectStore.getState();
    expect(s.positions.map(p => p.id)).toEqual(['b1']);
    expect(s.selectedPositionIds).toEqual([]);
    expect(s.projectId).toBe('B');
  });

  it('undo never reaches into the previous project', () => {
    useUndoStore.getState().checkpoint('Mover posição');
    useProjectStore.getState().updatePosition('a1', { x: 5 });
    useProjectStore.getState().replaceShow(show('B', ['b1']));
    expect(useUndoStore.getState().canUndo).toBe(false);
    expect(useUndoStore.getState().undo()).toBeNull();
    expect(useProjectStore.getState().positions.map(p => p.id)).toEqual(['b1']);
  });

  it('a first save (new show gets its id) keeps the history', () => {
    useProjectStore.getState().replaceShow({ ...show('X', []), projectId: null as unknown as string });
    useTimelineHistory.getState().clear();
    useUndoStore.getState().checkpoint('Editar');
    useProjectStore.getState().setProjectId('NEW');
    expect(useUndoStore.getState().canUndo).toBe(true);
  });
});
