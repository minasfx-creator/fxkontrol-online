/**
 * Guard: World Show presets must, post-remap, fire ≥80% of cues with caliber ≤6"
 * and never reference an unknown effectId. Pins the caliber policy v2.
 */
import { describe, it, expect } from 'vitest';
import { WORLD_SHOW_PRESETS } from '@/data/worldShowPresets';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';

const byId = new Map(EFFECT_LIBRARY.map(e => [e.id, e]));

describe('worldShowPresets caliber policy v2', () => {
  for (const preset of WORLD_SHOW_PRESETS) {
    it(`${preset.id}: every effectId resolves and ≥80% of shells are ≤6"`, () => {
      const { timelineItems } = preset.generate();
      expect(timelineItems.length).toBeGreaterThan(0);

      const shells = [];
      for (const it of timelineItems) {
        const eff = byId.get(it.effectId);
        expect(eff, `unknown effectId ${it.effectId} in ${preset.id}`).toBeDefined();
        if (eff!.partType === 'shell' && typeof eff!.caliber === 'number') {
          shells.push(eff!.caliber);
        }
      }
      if (shells.length === 0) return; // some presets are mine/comet heavy
      const small = shells.filter(c => c <= 6).length;
      const ratio = small / shells.length;
      expect(ratio, `${preset.id} only ${(ratio * 100).toFixed(0)}% shells ≤6"`).toBeGreaterThanOrEqual(0.8);
    });
  }
});
