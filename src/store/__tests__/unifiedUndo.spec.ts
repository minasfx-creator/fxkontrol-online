import { describe, it, expect, beforeEach } from 'vitest';
import { useProjectStore } from '@/store/useProjectStore';
import { useTimelineHistory, recordTimelineHistory } from '@/store/useTimelineHistory';
import { useUndoStore } from '@/store/useUndoStore';
import type { Position } from '@/types/projectTypes';

const pos = (id: string, x: number): Position => ({ id, name: id, x, y: 0, z: 0, heading: 0, pitch: 0, type: 'pyro' } as Position);

describe('one undo history for the whole editor', () => {
  beforeEach(() => {
    useProjectStore.setState({ timelineItems: [], positions: [pos('p1', 0)], trajectories: [] });
    useTimelineHistory.getState().clear();
  });

  it('undoes a gizmo move recorded through useUndoStore with the timeline history', () => {
    useUndoStore.getState().checkpoint('Mover posição');
    useProjectStore.getState().updatePosition('p1', { x: 42 });
    expect(useUndoStore.getState().canUndo).toBe(true);
    expect(useTimelineHistory.getState().undo()).toBe('Mover posição');
    expect(useProjectStore.getState().positions[0].x).toBe(0);
    expect(useUndoStore.getState().canRedo).toBe(true);
  });

  it('steps back through panel edits and cue edits in the order they were made', () => {
    useUndoStore.getState().checkpoint('Mover posição');
    useProjectStore.getState().updatePosition('p1', { x: 10 });
    recordTimelineHistory('Criar cue');
    useProjectStore.getState().addTimelineItem({ id: 'c1', effectId: 'fx', startTime: 1, trackIndex: 0, position: { x: 0, y: 0, z: 0 } } as never);

    expect(useUndoStore.getState().undo()).toBe('Criar cue');
    expect(useProjectStore.getState().timelineItems).toHaveLength(0);
    expect(useProjectStore.getState().positions[0].x).toBe(10);
    expect(useUndoStore.getState().undo()).toBe('Mover posição');
    expect(useProjectStore.getState().positions[0].x).toBe(0);
    expect(useUndoStore.getState().canUndo).toBe(false);
  });

  it('restores trajectories too', () => {
    useUndoStore.getState().checkpoint();
    useProjectStore.setState({ trajectories: [{ id: 't1' } as never] });
    useUndoStore.getState().undo();
    expect(useProjectStore.getState().trajectories).toHaveLength(0);
  });

  it('snapshots are copies: later edits do not leak into the history', () => {
    useUndoStore.getState().checkpoint();
    useProjectStore.getState().positions[0].x = 99; // a careless in-place write
    useProjectStore.getState().updatePosition('p1', { x: 5 });
    useUndoStore.getState().undo();
    expect(useProjectStore.getState().positions[0].x).toBe(0);
  });
});
