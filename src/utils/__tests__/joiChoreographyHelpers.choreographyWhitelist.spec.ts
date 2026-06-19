import { describe, it, expect } from 'vitest';
import { isChoreographyAction, CHOREOGRAPHY_ACTIONS } from '@/utils/joiChoreographyHelpers';

describe('isChoreographyAction whitelist', () => {
  it('accepts all pure ShowPlan-mutating actions', () => {
    const expected = [
      'addCue', 'removeCue', 'editCue', 'duplicateCue', 'mirrorCue', 'groupCues',
      'addEffect', 'replaceEffect', 'removeEffect',
      'reorderTimeline', 'moveCue', 'shiftCues',
      'setColor', 'setPattern', 'setHeight', 'setCaliber', 'setFiringPattern',
      'setHeading', 'setPitch', 'setPrefire', 'setDuration',
      'applyTemplate', 'applyPalette', 'applySymmetry',
      'suggestSequence', 'generateFormation', 'extendShow',
      'autoChoreograph', 'autoColorize', 'autoSpace',
    ];
    for (const a of expected) expect(isChoreographyAction(a)).toBe(true);
  });

  it('rejects physical/safety actions', () => {
    for (const a of ['arm', 'disarm', 'fire', 'eStop', 'lock', 'unlock',
                     'continuityCheck', 'fieldFire', 'transition', 'send']) {
      expect(isChoreographyAction(a)).toBe(false);
    }
  });

  it('rejects null/empty', () => {
    expect(isChoreographyAction(undefined)).toBe(false);
    expect(isChoreographyAction(null)).toBe(false);
    expect(isChoreographyAction('')).toBe(false);
  });

  it('whitelist is canonical (frozen size = 29)', () => {
    expect(CHOREOGRAPHY_ACTIONS.size).toBe(29);
  });
});
