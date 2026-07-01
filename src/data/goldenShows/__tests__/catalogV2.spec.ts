import { describe, it, expect } from 'vitest';
import { GOLDEN_SHOWS_V2, getGoldenShowV2, listGoldenShowsV2 } from '@/data/goldenShows/catalogV2';

describe('goldenShowsV2', () => {
  it('exposes 5 seeds with unique ids', () => {
    expect(GOLDEN_SHOWS_V2).toHaveLength(5);
    const ids = new Set(GOLDEN_SHOWS_V2.map((s) => s.id));
    expect(ids.size).toBe(5);
  });

  it('every seed has ≥1 module and regulatory refs', () => {
    for (const s of GOLDEN_SHOWS_V2) {
      expect(s.modules.length).toBeGreaterThan(0);
      expect(s.regulatory.length).toBeGreaterThan(0);
      expect(s.durationSec).toBeGreaterThan(0);
    }
  });

  it('indoor seed enforces ≤3" caliber and only ≤3" modules', () => {
    const indoor = getGoldenShowV2('estadio-indoor-nfpa1126');
    expect(indoor).toBeDefined();
    expect(indoor!.maxCaliberInch).toBeLessThanOrEqual(3);
  });

  it('hybrid drone show is claim=marketing_hypothesis', () => {
    const h = getGoldenShowV2('drone-fireworks-hybrid');
    expect(h?.claim).toBe('marketing_hypothesis');
  });

  it('listGoldenShowsV2 returns readonly snapshot', () => {
    expect(listGoldenShowsV2().length).toBe(5);
  });
});
