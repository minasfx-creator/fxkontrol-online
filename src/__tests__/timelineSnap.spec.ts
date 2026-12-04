import { describe, it, expect } from 'vitest';
import { snapTimelineTime } from '@/lib/timelineSnap';

const base = { pixelsPerSecond: 20, duration: 120 };

describe('snapTimelineTime', () => {
  it('retorna tempo cru quando nada está próximo', () => {
    const r = snapTimelineTime({ ...base, time: 42.37 });
    expect(r.snapped).toBe(false);
    expect(r.time).toBeCloseTo(42.37);
  });

  it('gruda no playhead (sincronia com áudio) com prioridade máxima', () => {
    const r = snapTimelineTime({ ...base, time: 30.2, playhead: 30, items: [{ id: 'a', startTime: 30.1, duration: 2, trackIndex: 0 }], trackIndex: 0 });
    expect(r.kind).toBe('playhead');
    expect(r.time).toBe(30);
  });

  it('gruda no fim do cue vizinho', () => {
    const r = snapTimelineTime({
      ...base, time: 12.1, trackIndex: 0,
      items: [{ id: 'a', startTime: 10, duration: 2, trackIndex: 0 }],
    });
    expect(r.kind).toBe('item-end');
    expect(r.time).toBeCloseTo(12);
  });

  it('ignora cues de outra track', () => {
    const r = snapTimelineTime({
      ...base, time: 12.1, trackIndex: 1,
      items: [{ id: 'a', startTime: 10, duration: 2, trackIndex: 0 }],
    });
    expect(r.snapped).toBe(false);
  });

  it('ignora o próprio cue ao reposicionar', () => {
    const r = snapTimelineTime({
      ...base, time: 12.1, trackIndex: 0, ignoreItemId: 'a',
      items: [{ id: 'a', startTime: 10, duration: 2, trackIndex: 0 }],
    });
    expect(r.snapped).toBe(false);
  });

  it('gruda no beat quando snapToBeat + bpm', () => {
    const r = snapTimelineTime({ ...base, time: 1.02, bpm: 120, snapToBeat: true });
    expect(['beat', 'measure']).toContain(r.kind);
    expect(r.time).toBeCloseTo(1);
  });

  it('não gruda em beat quando snapToBeat desligado', () => {
    const r = snapTimelineTime({ ...base, time: 1.02, bpm: 120, snapToBeat: false });
    expect(r.snapped).toBe(false);
  });

  it('clampeia dentro de [0, duration]', () => {
    expect(snapTimelineTime({ ...base, time: -5 }).time).toBe(0);
    expect(snapTimelineTime({ ...base, time: 999 }).time).toBe(120);
  });

  it('threshold escala com o zoom', () => {
    const zoomedOut = snapTimelineTime({ time: 10.3, pixelsPerSecond: 4, duration: 120, trackIndex: 0, items: [{ id: 'a', startTime: 8, duration: 2, trackIndex: 0 }] });
    expect(zoomedOut.snapped).toBe(true);
    const zoomedIn = snapTimelineTime({ time: 10.3, pixelsPerSecond: 80, duration: 120, trackIndex: 0, items: [{ id: 'a', startTime: 8, duration: 2, trackIndex: 0 }] });
    expect(zoomedIn.snapped).toBe(false);
  });
});
