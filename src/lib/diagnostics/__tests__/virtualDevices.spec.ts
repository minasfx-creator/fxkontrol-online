import { describe, it, expect } from 'vitest';
import { createVirtualLab, toggleVirtualLight } from '../virtualDevices';
describe('isolated virtual light laboratory', () => {
  it('starts with eight unlit illustrations and no events', () => {
    const lab = createVirtualLab();
    expect(lab.devices).toHaveLength(8);
    expect(lab.devices.every(d => !d.illuminated)).toBe(true);
    expect(lab.events).toEqual([]);
  });
  it('toggles only the selected illustration without mutating previous state', () => {
    const previous = createVirtualLab();
    const next = toggleVirtualLight(previous, 3);
    expect(next.devices.filter(d => d.illuminated).map(d => d.id)).toEqual([3]);
    expect(previous.devices.every(d => !d.illuminated)).toBe(true);
    expect(toggleVirtualLight(next, 3).devices.every(d => !d.illuminated)).toBe(true);
  });
  it('ignores unknown identifiers', () => {
    const lab = createVirtualLab();
    expect(toggleVirtualLight(lab, 99)).toBe(lab);
  });
  it('keeps at most fifty local interaction events', () => {
    let lab = createVirtualLab();
    for (let i = 0; i < 60; i++) lab = toggleVirtualLight(lab, 1);
    expect(lab.events).toHaveLength(50);
    expect(lab.events[0].sequence).toBe(60);
  });
  it('reset returns a fresh independent laboratory', () => {
    const changed = toggleVirtualLight(createVirtualLab(), 1);
    expect(createVirtualLab().events).toEqual([]);
    expect(changed.devices[0].illuminated).toBe(true);
  });
});
