import { describe, it, expect, beforeEach } from 'vitest';
import { useProjectStore } from '@/store/useProjectStore';
import { useTimelineHistory, recordTimelineHistory } from '@/store/useTimelineHistory';
import type { TimelineItem } from '@/types/projectTypes';

const mk = (id: string, startTime: number): TimelineItem => ({
  id, effectId: 'fx-1', startTime, trackIndex: 0, position: { x: 0, y: 0, z: 0 },
} as TimelineItem);

describe('timeline undo/redo', () => {
  beforeEach(() => {
    useProjectStore.setState({ timelineItems: [], positions: [] });
    useTimelineHistory.getState().clear();
  });

  it('desfaz e refaz a criação de um cue', () => {
    recordTimelineHistory('Criar cue');
    useProjectStore.getState().addTimelineItem(mk('a', 5));
    expect(useProjectStore.getState().timelineItems).toHaveLength(1);

    useTimelineHistory.getState().undo();
    expect(useProjectStore.getState().timelineItems).toHaveLength(0);

    useTimelineHistory.getState().redo();
    expect(useProjectStore.getState().timelineItems).toHaveLength(1);
  });

  it('desfaz o reposicionamento mantendo o tempo original', () => {
    useProjectStore.getState().addTimelineItem(mk('a', 5));
    recordTimelineHistory('Mover cue');
    useProjectStore.getState().updateTimelineItem('a', { startTime: 12.5 });
    expect(useProjectStore.getState().timelineItems[0].startTime).toBe(12.5);

    useTimelineHistory.getState().undo();
    expect(useProjectStore.getState().timelineItems[0].startTime).toBe(5);

    useTimelineHistory.getState().redo();
    expect(useProjectStore.getState().timelineItems[0].startTime).toBe(12.5);
  });

  it('limpa o redo ao registrar nova alteração', () => {
    recordTimelineHistory('Criar cue');
    useProjectStore.getState().addTimelineItem(mk('a', 1));
    useTimelineHistory.getState().undo();
    expect(useTimelineHistory.getState().future).toHaveLength(1);

    recordTimelineHistory('Criar cue');
    useProjectStore.getState().addTimelineItem(mk('b', 2));
    expect(useTimelineHistory.getState().future).toHaveLength(0);
  });

  it('undo/redo sem histórico é no-op', () => {
    expect(useTimelineHistory.getState().undo()).toBeNull();
    expect(useTimelineHistory.getState().redo()).toBeNull();
  });
});
