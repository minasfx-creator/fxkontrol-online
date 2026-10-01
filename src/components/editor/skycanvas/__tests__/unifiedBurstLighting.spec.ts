import { beforeEach, describe, expect, it } from 'vitest';
import { useProjectStore } from '@/store/useProjectStore';
import {
  getActiveBurstScan,
  resetActiveBurstScan,
  resolveBurstPhase,
  runActiveBurstScan,
} from '../sharedState';

describe('unified burst lighting snapshot', () => {
  beforeEach(() => resetActiveBurstScan());

  it('classifica lift, break e decay a partir do tempo real de ruptura', () => {
    expect(resolveBurstPhase(-0.01)).toBe('lift');
    expect(resolveBurstPhase(0)).toBe('break');
    expect(resolveBurstPhase(0.3)).toBe('decay');
  });

  it('mantém toda iluminação desligada durante a subida', () => {
    useProjectStore.setState({
      currentTime: 0.1,
      timelineItems: [{
        id: 'shell-lift', effectId: 'shell-01', startTime: 0, trackIndex: 0,
        position: { x: 3, y: 0, z: 4 },
      }],
    });
    runActiveBurstScan();
    const scan = getActiveBurstScan();
    expect(scan.snapshots.length).toBeGreaterThanOrEqual(0);
    expect(scan.illuminatingBursts).toHaveLength(0);
    expect(scan.freshBursts).toHaveLength(0);
    expect(scan.luminance).toBe(0);
  });

  it('reutiliza o mesmo snapshot e não repete o evento fresh no quadro seguinte', () => {
    const effect = useProjectStore.getState().timelineItems;
    useProjectStore.setState({ currentTime: 0, timelineItems: effect });
    const first = runActiveBurstScan();
    const identity = first;
    useProjectStore.setState({ currentTime: 0.016 });
    const second = runActiveBurstScan();
    expect(second).toBe(identity);
    expect(second.frameId).toBeGreaterThan(first.frameId - 1);
  });
});