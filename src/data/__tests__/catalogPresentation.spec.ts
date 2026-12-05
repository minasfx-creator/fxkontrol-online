import { describe, it, expect } from 'vitest';
import { EFFECT_LIBRARY, type Effect } from '@/data/effectLibrary';
import { FINALE_SHELL_PRESET_EFFECTS } from '@/data/finaleShellPresetEffects';
import { FWSIM_BUILTIN_EFFECTS } from '@/data/fwsimBuiltinPresets';
import { FWE_MINE_EFFECTS } from '@/data/fweMineCatalog';
import { getStandardEffects } from '@/data/standardEffectsCatalog';
import { getFinaleEffects } from '@/data/effectsLibraries';
import { FWE_UPLOADED_EFFECTS } from '@/data/fweUploadedEffects';
import { resolveEffectThumb, displayEffectSwatch } from '@/data/effectThumbnails';

// Every bundled entry, including duplicate IDs across sources. No playback,
// physical parameter evaluation, cue generation or hardware dependencies.
const sources: Array<[string, Effect[]]> = [
  ['FXK', EFFECT_LIBRARY],
  ['Finale presets', FINALE_SHELL_PRESET_EFFECTS],
  ['FWsim', FWSIM_BUILTIN_EFFECTS],
  ['FWE Mine', FWE_MINE_EFFECTS],
  ['Standard Effects', getStandardEffects()],
  ['Finale libraries', getFinaleEffects()],
  ['FWE uploaded bundle', FWE_UPLOADED_EFFECTS],
];
describe('bundled catalog presentation', () => {
  for (const [source, entries] of sources) {
    describe(source, () => {
      it('contains entries', () => expect(entries.length).toBeGreaterThan(0));
      for (const [index, effect] of entries.entries()) {
        it(`row ${index + 1}: ${effect.id} has display metadata and a safe thumbnail fallback`, () => {
          expect(typeof effect.id).toBe('string');
          expect(effect.id.trim()).not.toBe('');
          expect(typeof effect.name).toBe('string');
          expect(effect.name.trim()).not.toBe('');
          const thumb = resolveEffectThumb(effect);
          expect(thumb === null || (typeof thumb === 'string' && thumb.trim().length > 0)).toBe(true);
          expect(displayEffectSwatch(effect.color)).toMatch(/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i);
        });
      }
    });
  }
});
describe('decorative swatches', () => {
  it('preserves supported hexadecimal display colors', () => {
    for (const value of ['#fff', '#F01234', '#1234', '#abcdef80']) expect(displayEffectSwatch(value)).toBe(value);
  });
  it('falls back for invalid values without mutating the effect', () => {
    for (const value of [null, undefined, '', 'invalid', '#12', 42]) expect(displayEffectSwatch(value)).toBe('#64748b');
  });
  it('ignores a whitespace-only thumbnail override', () => {
    const effect = { ...EFFECT_LIBRARY[0], thumbUrl: '   ' };
    expect(resolveEffectThumb(effect)).toBe(resolveEffectThumb({ ...effect, thumbUrl: undefined }));
  });
});
