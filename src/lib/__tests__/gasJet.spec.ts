import { describe, it, expect } from 'vitest';
import { CO2_PROFILE, FLAME_PROFILE, gasHeightAt, gasJetSpan, gasLaunchSpeed } from '../gasJetPhysics';
import { gasJetKindOf } from '../gasJetCues';
import { findEffectById } from '@/data/effectsLibraries/resolveEffect';

describe('gas jet physics', () => {
  it('the jet front reaches the nominal height at the front time', () => {
    for (const p of [FLAME_PROFILE, CO2_PROFILE]) {
      for (const h of [4, 8, 12]) {
        const v0 = gasLaunchSpeed(h, p);
        expect(gasHeightAt(v0, p.frontTime, p)).toBeCloseTo(h, 5);
      }
    }
  });

  it('flames keep rising by buoyancy, CO2 sinks after the push', () => {
    const vf = gasLaunchSpeed(8, FLAME_PROFILE);
    expect(gasHeightAt(vf, 1.0, FLAME_PROFILE)).toBeGreaterThan(gasHeightAt(vf, 0.6, FLAME_PROFILE));
    const vc = gasLaunchSpeed(6, CO2_PROFILE);
    expect(gasHeightAt(vc, 2.5, CO2_PROFILE)).toBeLessThan(gasHeightAt(vc, 1.0, CO2_PROFILE));
  });

  it('a cue stays visible for the gas still in the air', () => {
    expect(gasJetSpan(3, FLAME_PROFILE)).toBeCloseTo(3 + FLAME_PROFILE.tail);
  });
});

describe('gasJetKindOf', () => {
  it('routes every flame projector and the CO2 jets to the engine', () => {
    expect(gasJetKindOf(findEffectById('sfx-04')!)).toBe('flame');
    expect(gasJetKindOf(findEffectById('fl-showven-SHV0900')!)).toBe('flame');
    expect(gasJetKindOf(findEffectById('sfx-01')!)).toBe('co2');
    expect(gasJetKindOf(findEffectById('sfx-02')!)).toBe('co2');
    expect(gasJetKindOf(findEffectById('mort-01')!)).toBeNull();
    expect(gasJetKindOf(findEffectById('sfx-06')!)).toBeNull();
  });
});
