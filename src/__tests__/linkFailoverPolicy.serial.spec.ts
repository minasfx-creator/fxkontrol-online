import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/lib/wiredDmxEngine', () => {
  return { getActiveStream: vi.fn() };
});
vi.mock('@/core/protocols/ArtNetBridge', () => {
  return {
    artNetBridge: {
      _state: 'connected' as 'connected' | 'disconnected',
      getState() { return this._state; },
      setState(s: any) { this._state = s; },
    },
  };
});
vi.mock('@/core/reliability/blackBoxRecorder', () => ({
  blackbox: { record: vi.fn() },
}));

import { linkFailoverPolicy } from '@/core/protocols/LinkFailoverPolicy';
import { getActiveStream } from '@/lib/wiredDmxEngine';
import { artNetBridge } from '@/core/protocols/ArtNetBridge';

describe('LinkFailoverPolicy · serial honesty', () => {
  beforeEach(() => {
    (artNetBridge as any).setState('connected');
    (getActiveStream as any).mockReturnValue(null);
    linkFailoverPolicy.stopMonitoring();
  });

  it('marks serial as connected when a live stream exists', () => {
    (getActiveStream as any).mockReturnValue({ link: { write() {}, close() {}, info: { transport: 'web-serial', label: '' } } });
    expect(linkFailoverPolicy.getStatus().serial).toBe('connected');
  });

  it('reports serial=disconnected when no active stream', () => {
    expect(linkFailoverPolicy.getStatus().serial).toBe('disconnected');
  });
});
