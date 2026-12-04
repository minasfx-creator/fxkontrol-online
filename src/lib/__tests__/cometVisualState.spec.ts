import { describe, it, expect } from 'vitest';
import { cometEnvelope, cometLightIntensity, seededCometRandom } from '../cometVisualState';
import { loadBurstLabSettings } from '../burstLabCalibration';

describe('canonical comet presentation', () => {
  it('ends emission before the apex while the wake can decay separately', () => {
    expect(cometEnvelope(0.25).emitting).toBe(true);
    expect(cometEnvelope(0.75).emitting).toBe(false);
    expect(cometEnvelope(1).head).toBe(0);
  });
  it('never lights the ground or retains head light after combustion', () => {
    expect(cometLightIntensity(0.25, 0, 6)).toBe(0);
    expect(cometLightIntensity(0.25, 30, 6)).toBeGreaterThan(0);
    expect(cometLightIntensity(1, 30, 6)).toBe(0);
  });
  it('replays the exact same A/B particle seeds', () => {
    const a = seededCometRandom(42), b = seededCometRandom(42);
    for (let i = 0; i < 300; i++) expect(a()).toBe(b());
  });
  it('persists the comet and its composition without changing older shell settings', () => {
    const saved = { effect: 'comet', cometAppearance: 'crackling', caliber: 4, pattern: 'peony', leftPreset: 'finale-reference', rightPreset: 'field-realistic' };
    expect(loadBurstLabSettings({ getItem: () => JSON.stringify(saved) })).toEqual(saved);
  });
});