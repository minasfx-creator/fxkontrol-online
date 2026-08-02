import { describe, it, expect } from 'vitest';
import {
  AIR_DENSITY,
  ballisticDragK,
  frontalArea,
  grainMass,
  ogiveCount,
  ogiveIndex,
  profileForPattern,
  relativeDragFactor,
  relativeTrailDragFactor,
  ringDir,
  starDragK,
  trailDragK,
  atmosphericCurl,
} from '../starBallistics';

describe('starBallistics — arrasto quadrático físico', () => {
  it('k = 0.5·ρ·Cd·A/m confere com o cálculo manual', () => {
    const d = 0.01, cd = 0.47, rho = 1750;
    const expected = (0.5 * AIR_DENSITY * cd * frontalArea(d)) / grainMass(d, rho);
    expect(ballisticDragK(d, cd, rho)).toBeCloseTo(expected, 10);
  });

  it('partícula menor tem área/massa maior ⇒ freia mais', () => {
    const big = ballisticDragK(0.014, 0.47, 1750);
    const small = ballisticDragK(0.002, 0.47, 1750);
    expect(small).toBeGreaterThan(big * 5);
  });

  it('rastro sempre desacelera mais rápido que a ogiva principal', () => {
    for (const p of ['peony', 'willow', 'kamuro', 'dahlia', 'ring'] as const) {
      const prof = profileForPattern(p);
      expect(trailDragK(prof)).toBeGreaterThan(starDragK(prof) * 3);
      expect(relativeTrailDragFactor(p)).toBeGreaterThan(relativeDragFactor(p));
    }
  });

  it('willow/kamuro caem longe: arrasto relativo menor que o peony', () => {
    expect(relativeDragFactor('willow')).toBeLessThan(1);
    expect(relativeDragFactor('kamuro')).toBeLessThan(relativeDragFactor('willow'));
    expect(relativeDragFactor('peony')).toBeCloseTo(1, 10);
  });

  it('anel usa estrela leve ⇒ arrasto relativo maior que o peony', () => {
    expect(relativeDragFactor('ring')).toBeGreaterThan(1);
  });

  it('massa cresce com o cubo do diâmetro', () => {
    expect(grainMass(0.02, 1750) / grainMass(0.01, 1750)).toBeCloseTo(8, 6);
  });
});

describe('starBallistics — matriz de padrão do anel', () => {
  it('espaçamento azimutal uniforme e módulo unitário', () => {
    const n = 64;
    for (let i = 0; i < n; i++) {
      const d = ringDir(i, n, 0, 0, 0);
      expect(Math.hypot(d.sx, d.sy, d.sz)).toBeCloseTo(1, 6);
      expect(d.theta).toBeCloseTo((i / n) * Math.PI * 2, 10);
    }
  });

  it('sem tilt as estrelas ficam confinadas ao plano (Y≈0)', () => {
    for (let i = 0; i < 32; i++) {
      expect(Math.abs(ringDir(i, 32, 0, 0, 0).sy)).toBeLessThan(1e-9);
    }
  });

  it('tilt tira o disco da horizontal', () => {
    const tilted = Array.from({ length: 32 }, (_, i) => ringDir(i, 32, Math.PI / 4, 0, 0));
    expect(Math.max(...tilted.map(d => Math.abs(d.sy)))).toBeGreaterThan(0.5);
  });

  it('cobre 360° sem buracos: maior gap angular ≈ passo uniforme', () => {
    const n = 40;
    const angles = Array.from({ length: n }, (_, i) => ringDir(i, n, 0, 0, 0).theta).sort((a, b) => a - b);
    let maxGap = angles[0] + (Math.PI * 2 - angles[n - 1]);
    for (let i = 1; i < n; i++) maxGap = Math.max(maxGap, angles[i] - angles[i - 1]);
    expect(maxGap).toBeLessThanOrEqual((Math.PI * 2) / n + 1e-9);
  });
});

describe('starBallistics — ogivas (willow/palm)', () => {
  it('usa poucas ogivas comparado ao total de estrelas', () => {
    expect(ogiveCount(200)).toBe(32);
    expect(ogiveCount(200)).toBeLessThan(200 * 0.25);
  });

  it('respeita o mínimo para calibres pequenos', () => {
    expect(ogiveCount(10)).toBe(8);
  });

  it('distribui as estrelas de forma balanceada entre as ogivas', () => {
    const stars = 96, og = ogiveCount(stars);
    const buckets = new Array(og).fill(0);
    for (let i = 0; i < stars; i++) buckets[ogiveIndex(i, og)]++;
    expect(Math.max(...buckets) - Math.min(...buckets)).toBeLessThanOrEqual(1);
  });
});

describe('starBallistics — correntes de ar', () => {
  const out: [number, number, number] = [0, 0, 0];

  it('é determinístico e limitado a [-1,1]', () => {
    atmosphericCurl(12, 80, -30, 3.2, out);
    const first = [...out];
    atmosphericCurl(12, 80, -30, 3.2, out);
    expect(out).toEqual(first);
    for (const c of out) expect(Math.abs(c)).toBeLessThanOrEqual(1);
  });

  it('componente vertical é mais fraca que as horizontais', () => {
    let maxY = 0, maxXZ = 0;
    for (let i = 0; i < 200; i++) {
      atmosphericCurl(i * 7, i * 3, i * 11, i * 0.37, out);
      maxY = Math.max(maxY, Math.abs(out[1]));
      maxXZ = Math.max(maxXZ, Math.abs(out[0]), Math.abs(out[2]));
    }
    expect(maxY).toBeLessThan(maxXZ * 0.5);
  });

  it('é de baixa frequência: varia pouco em 1 m', () => {
    atmosphericCurl(0, 60, 0, 0, out);
    const a = [...out];
    atmosphericCurl(1, 60, 0, 0, out);
    expect(Math.abs(out[0] - a[0])).toBeLessThan(0.15);
    expect(Math.abs(out[2] - a[2])).toBeLessThan(0.15);
  });
});
