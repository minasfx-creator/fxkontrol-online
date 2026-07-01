import { describe, it, expect, beforeEach } from 'vitest';
import { effectVectorDebug } from '../effectVectorDebug';

const sample = (id: string) => ({
  id,
  family: 'comet',
  position: [0, 0, 0] as [number, number, number],
  canonical: [0, 1, 0] as [number, number, number],
  resolved: [0, 1, 0] as [number, number, number],
});

describe('effectVectorDebug', () => {
  beforeEach(() => effectVectorDebug.clear());

  it('publish is idempotent per id — no ring inflation on re-render', () => {
    effectVectorDebug.publish(sample('comet:a'));
    effectVectorDebug.publish(sample('comet:a'));
    effectVectorDebug.publish(sample('comet:a'));
    expect(effectVectorDebug.list()).toHaveLength(1);
  });

  it('retract removes the entry for a given id', () => {
    effectVectorDebug.publish(sample('comet:a'));
    effectVectorDebug.publish(sample('mine:b'));
    effectVectorDebug.retract('comet:a');
    const list = effectVectorDebug.list();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('mine:b');
  });

  it('retract on unknown id is a no-op', () => {
    effectVectorDebug.publish(sample('comet:a'));
    effectVectorDebug.retract('does-not-exist');
    expect(effectVectorDebug.list()).toHaveLength(1);
  });

  it('subscribers observe publish and retract', () => {
    const seen: number[] = [];
    const unsub = effectVectorDebug.subscribe((s) => seen.push(s.length));
    effectVectorDebug.publish(sample('x'));
    effectVectorDebug.retract('x');
    unsub();
    // initial (0), after publish (1), after retract (0)
    expect(seen).toEqual([0, 1, 0]);
  });
});
