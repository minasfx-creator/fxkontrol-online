import { describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  isPlaying: false,
  currentTime: 1.5,
  selectedEffectId: null as string | null,
  selectedPositionId: null as string | null,
  positions: [] as { id: string; x: number; y: number; z: number }[],
  selectedTimelineItemIds: [] as string[],
  selectedTimelineItemId: null as string | null,
  selectedPositionIds: [] as string[],
  setPlaying: vi.fn((v: boolean) => { store.isPlaying = v; }),
  addTimelineItem: vi.fn(),
  selectTimelineItem: vi.fn(),
  removeMultipleTimelineItems: vi.fn(),
  removePosition: vi.fn(),
  duplicateTimelineItems: vi.fn(),
  addPosition: vi.fn(),
  selectMultiplePositions: vi.fn(),
  timelineItems: [] as { id: string }[],
}));
const checkpoint = vi.hoisted(() => vi.fn());
vi.mock('@/store/useProjectStore', () => ({ useProjectStore: { getState: () => store, setState: vi.fn() } }));
vi.mock('@/store/useUndoStore', () => ({ useUndoStore: { getState: () => ({ checkpoint }) } }));
vi.mock('@/data/effectsLibraries/resolveEffect', () => ({ findEffectById: (id: string) => ({ name: `FX ${id}` }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

import { claimKeyEvent, deleteSelection, duplicateSelection, insertCueAtPlayhead, togglePlayback } from '../editorKeyActions';

describe('editorKeyActions', () => {
  it('lets only the first listener claim a key event', () => {
    const e = new KeyboardEvent('keydown', { key: ' ' });
    expect(claimKeyEvent(e)).toBe(true);
    expect(claimKeyEvent(e)).toBe(false);
    expect(claimKeyEvent(new KeyboardEvent('keydown', { key: ' ' }))).toBe(true);
  });

  it('simulates two listeners on one Space press: playback toggles exactly once', () => {
    store.isPlaying = false;
    const e = new KeyboardEvent('keydown', { key: ' ' });
    if (claimKeyEvent(e)) togglePlayback();
    if (claimKeyEvent(e)) togglePlayback();
    expect(store.isPlaying).toBe(true);
  });

  it('inserts one cue at the playhead using the selected effect and position', () => {
    store.selectedEffectId = 'shell-red';
    store.selectedPositionId = 'p1';
    store.positions = [{ id: 'p1', x: 3, y: 0, z: -2 }];
    insertCueAtPlayhead();
    expect(checkpoint).toHaveBeenCalled();
    expect(store.addTimelineItem).toHaveBeenCalledTimes(1);
    expect(store.addTimelineItem.mock.calls[0][0]).toMatchObject({
      effectId: 'shell-red', positionId: 'p1', startTime: 1.5, position: { x: 3, y: 0, z: -2 },
    });
  });

  it('deletes selected cues before positions', () => {
    store.selectedTimelineItemIds = ['c1', 'c2'];
    store.selectedPositionIds = ['p1'];
    deleteSelection();
    expect(store.removeMultipleTimelineItems).toHaveBeenCalledWith(['c1', 'c2']);
    expect(store.removePosition).not.toHaveBeenCalled();
    store.selectedTimelineItemIds = [];
    deleteSelection();
    expect(store.removePosition).toHaveBeenCalledWith('p1');
  });

  it('duplicates cues when cues are selected, never positions too', () => {
    store.selectedTimelineItemIds = ['c1'];
    store.selectedPositionIds = ['p1'];
    store.duplicateTimelineItems.mockImplementation(() => { store.timelineItems = [...store.timelineItems, { id: 'c1-copy' }]; });
    duplicateSelection();
    expect(store.duplicateTimelineItems).toHaveBeenCalledWith(['c1']);
    expect(store.addPosition).not.toHaveBeenCalled();
    expect(store.selectTimelineItem).toHaveBeenCalledWith('c1-copy');
  });

  it('duplicates positions with an offset when no cue is selected', () => {
    store.selectedTimelineItemIds = [];
    store.selectedTimelineItemId = null;
    store.selectedPositionIds = ['p1'];
    store.positions = [{ id: 'p1', x: 3, y: 0, z: -2, name: 'P1' } as never];
    store.duplicateTimelineItems.mockClear();
    duplicateSelection();
    expect(store.duplicateTimelineItems).not.toHaveBeenCalled();
    expect(store.addPosition.mock.calls[0][0]).toMatchObject({ x: 5, z: 0, name: 'P1-Copy' });
    expect(store.selectMultiplePositions).toHaveBeenCalledTimes(1);
  });
});
