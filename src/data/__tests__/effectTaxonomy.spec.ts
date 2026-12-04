import { describe, it, expect } from 'vitest';
import { EFFECT_FAMILIES, effectFamily, effectSource, compareEffectsForLibrary } from '../effectTaxonomy';
import { EFFECT_LIBRARY, type Effect } from '../effectLibrary';
import { getAllEffects, findEffectById } from '../effectsLibraries/resolveEffect';

const fam = (id: string) => effectFamily(findEffectById(id)!);

describe('effectFamily', () => {
  it('separates flames, CO2 and cold sparks that shared the "sfx" category', () => {
    expect(fam('sfx-01')).toBe('co2');
    expect(fam('sfx-04')).toBe('chamas');
    expect(fam('sfx-03')).toBe('faiscas_frias');
    expect(fam('sfx-06')).toBe('confete');
    expect(fam('sfx-08')).toBe('atmosfera');
  });

  it('puts every shell in one drawer regardless of the library', () => {
    expect(fam('mort-01')).toBe('bombas');
    expect(fam('fin-01-peony')).toBe('bombas');
  });

  it('files the Finale presets that had no visible category', () => {
    for (const e of EFFECT_LIBRARY.filter(x => x.category === 'finale_presets')) {
      expect(effectFamily(e)).not.toBe('outros');
    }
  });

  it('files every library effect into a known drawer, with almost nothing left in "Outros"', () => {
    const keys = new Set(EFFECT_FAMILIES.map(f => f.key));
    const all = getAllEffects();
    const others = all.filter(e => effectFamily(e) === 'outros');
    for (const e of all) expect(keys.has(effectFamily(e))).toBe(true);
    expect(others.length).toBeLessThan(all.length * 0.01);
  });

  it('routes Showven flame and spark units by device code', () => {
    const base = { type: 'sfx' as const, partType: 'sfx' as const };
    expect(effectFamily({ ...base, name: 'SHV1188 — SVCFLM [009/0000] With Safety Channel' })).toBe('chamas');
    expect(effectFamily({ ...base, name: 'SHV3018 — SVSPK [014/0000] With Pre-Heat' })).toBe('faiscas_frias');
  });
});

describe('effectSource', () => {
  it('tags each library', () => {
    expect(effectSource({ id: 'mort-01' })).toBe('FXKontrol');
    expect(effectSource({ id: 'fl-showven-SHV0900' })).toBe('Showven');
    expect(effectSource({ id: 'se-2024-flamejet-2024' })).toBe('Finale');
    expect(effectSource({ id: 'fin-01-peony' })).toBe('FWsim');
  });
});

describe('compareEffectsForLibrary', () => {
  it('orders by caliber then name', () => {
    const mk = (name: string, caliber?: number) => ({ name, caliber } as Effect);
    const sorted = [mk('Willow', 6), mk('Peony', 3), mk('Crown', 3)].sort(compareEffectsForLibrary);
    expect(sorted.map(e => e.name)).toEqual(['Crown', 'Peony', 'Willow']);
  });
});
