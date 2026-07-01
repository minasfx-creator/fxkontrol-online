import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { effectVectorDebug } from '../effectVectorDebug';

describe('effectVectorDebug — configurable TTL', () => {
  beforeEach(() => {
    effectVectorDebug.clear();
    effectVectorDebug.resetTtl();
  });
  afterEach(() => {
    effectVectorDebug.resetTtl();
  });

  it('defaults TTL to 1500ms', () => {
    expect(effectVectorDebug.getTtl()).toBe(1500);
  });

  it('setTtl clamps to [50, 60000]', () => {
    expect(effectVectorDebug.setTtl(0)).toBe(50);
    expect(effectVectorDebug.setTtl(999999)).toBe(60000);
    expect(effectVectorDebug.setTtl(3000)).toBe(3000);
  });

  it('resetTtl restores the default', () => {
    effectVectorDebug.setTtl(5000);
    effectVectorDebug.resetTtl();
    expect(effectVectorDebug.getTtl()).toBe(1500);
  });

  it('prunes entries older than TTL when listing', async () => {
    effectVectorDebug.setTtl(60);
    effectVectorDebug.publish({
      id: 'a',
      position: [0, 0, 0],
      canonical: [0, 1, 0],
      resolved: [0, 1, 0],
      family: 'comet',
    });
    expect(effectVectorDebug.list().length).toBe(1);
    await new Promise((r) => setTimeout(r, 120));
    // list() triggers prune
    expect(effectVectorDebug.list().length).toBe(0);
  });
});
