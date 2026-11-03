import { describe, it, expect } from 'vitest';
import { burstStarLook, henyeyGreenstein, GLSL_STREAK, GLSL_HG_PHASE } from '../burstStarLook';

describe('burstStarLook — assinatura por tipo de bomba', () => {
  it('willow risca mais longo que chrysanthemum, que risca mais que peony', () => {
    const peony = burstStarLook('peony');
    const chrys = burstStarLook('chrysanthemum');
    const willow = burstStarLook('willow');
    expect(chrys.stretch).toBeGreaterThan(peony.stretch);
    expect(willow.stretch).toBeGreaterThan(chrys.stretch);
  });

  it('peony tem núcleo HDR mais forte que willow (willow é carvão dourado)', () => {
    expect(burstStarLook('peony').coreHdr).toBeGreaterThan(burstStarLook('willow').coreHdr);
  });

  it('willow tem a fumaça mais retroiluminada das três', () => {
    expect(burstStarLook('willow').smokeBacklight).toBeGreaterThan(burstStarLook('peony').smokeBacklight);
  });

  it('padrão desconhecido cai no visual neutro', () => {
    expect(burstStarLook('nao-existe').stretch).toBe(1);
    expect(burstStarLook(undefined).coreHdr).toBe(1);
  });
});

describe('henyeyGreenstein — fumaça entre câmera e burst brilha mais', () => {
  it('espalhamento frontal > lateral > traseiro', () => {
    const fwd = henyeyGreenstein(1, 0.55);
    const side = henyeyGreenstein(0, 0.55);
    const back = henyeyGreenstein(-1, 0.55);
    expect(fwd).toBeGreaterThan(side);
    expect(side).toBeGreaterThan(back);
  });

  it('g=0 é isotrópico (=1)', () => {
    expect(henyeyGreenstein(0.3, 0)).toBeCloseTo(1, 6);
  });

  it('chunks GLSL são ASCII', () => {
    for (const c of [GLSL_STREAK, GLSL_HG_PHASE]) expect(/[^\x00-\x7F]/.test(c)).toBe(false);
  });
});
