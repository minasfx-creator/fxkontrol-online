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
    expect(scan.snapshots).toHaveLength(1);
    expect(scan.snapshots[0].phase).toBe('lift');
    expect(scan.snapshots[0].intensity).toBe(0);
    expect(scan.illuminatingBursts).toHaveLength(0);
    expect(scan.freshBursts).toHaveLength(0);
    expect(scan.luminance).toBe(0);
  });

  it('emite fresh uma vez ao cruzar o break e permanece estável ao voltar a timeline', () => {
    useProjectStore.setState({
      currentTime: 1.99,
      timelineItems: [{
        id: 'shell-crossing', effectId: 'shell-01', startTime: 0, trackIndex: 0,
        position: { x: 3, y: 0, z: 4 },
      }],
    });
    const identity = runActiveBurstScan();
    expect(identity.snapshots[0].phase).toBe('lift');

    useProjectStore.setState({ currentTime: 2.01 });
    const frameAtBreak = runActiveBurstScan().frameId;
    expect(getActiveBurstScan().freshBursts).toHaveLength(1);
    expect(getActiveBurstScan().freshBursts[0].y).toBeGreaterThan(0);

    useProjectStore.setState({ currentTime: 2.02 });
    expect(runActiveBurstScan()).toBe(identity);
    expect(getActiveBurstScan().frameId).toBe(frameAtBreak + 1);
    expect(getActiveBurstScan().freshBursts).toHaveLength(0);

    useProjectStore.setState({ currentTime: 1.5 });
    runActiveBurstScan();
    expect(getActiveBurstScan().freshBursts).toHaveLength(0);
    useProjectStore.setState({ currentTime: 2.01 });
    runActiveBurstScan();
    expect(getActiveBurstScan().freshBursts).toHaveLength(1);
  });
});