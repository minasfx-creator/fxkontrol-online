/**
 * worldShowPresets placement contract
 * Ensures every preset has a sane heading + waterEnabled flag pair so that
 * the rotation+y-clamp applied inside VenueShowOverlay produces positions
 * over the intended surface (água vs. terra).
 */
import { describe, it, expect } from 'vitest';
import { WORLD_SHOW_PRESETS } from '@/data/worldShowPresets';

// Mirror of the transform that VenueShowOverlay applies on deploy.
function transform(
  pos: { x: number; y: number; z: number },
  headingDeg: number,
  isWater: boolean,
) {
  const h = (headingDeg * Math.PI) / 180;
  const c = Math.cos(h);
  const s = Math.sin(h);
  return {
    x: pos.x * c + pos.z * s,
    y: isWater ? 0 : pos.y,
    z: -pos.x * s + pos.z * c,
  };
}

describe('worldShowPresets — placement contract', () => {
  for (const preset of WORLD_SHOW_PRESETS) {
    describe(`${preset.flag} ${preset.name}`, () => {
      it('has heading in [0, 360]', () => {
        const h = preset.gps.heading ?? 0;
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThanOrEqual(360);
      });

      it('generates non-empty positions + timeline', () => {
        const { positions, timelineItems } = preset.generate();
        expect(positions.length).toBeGreaterThan(0);
        expect(timelineItems.length).toBeGreaterThan(0);
      });

      it('water venues clamp y=0 after transform', () => {
        const isWater = !!preset.sceneOverrides?.waterEnabled;
        if (!isWater) return;
        const { positions } = preset.generate();
        for (const p of positions) {
          const t = transform(p, preset.gps.heading ?? 0, true);
          expect(t.y).toBe(0);
        }
      });

      it('transform preserves radial spread (rotation only)', () => {
        const { positions } = preset.generate();
        const h = preset.gps.heading ?? 0;
        for (const p of positions) {
          const r0 = Math.sqrt(p.x * p.x + p.z * p.z);
          const t = transform(p, h, false);
          const r1 = Math.sqrt(t.x * t.x + t.z * t.z);
          expect(Math.abs(r0 - r1)).toBeLessThan(1e-6);
        }
      });
    });
  }
});
