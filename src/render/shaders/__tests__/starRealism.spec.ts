import { describe, it, expect } from 'vitest';
import {
  starTemperatureAt,
  starRadiance,
  GLSL_BLACKBODY,
  GLSL_STAR_COOLING,
  GLSL_MOTION_STRETCH,
  STAR_T0_K,
  STAR_T_AMBIENT_K,
} from '../starRealism';

describe('starRealism — resfriamento de Newton', () => {
  it('começa em T0 e decai monotonicamente rumo ao ambiente', () => {
    expect(starTemperatureAt(0)).toBeCloseTo(STAR_T0_K, 6);
    let prev = Infinity;
    for (let i = 0; i <= 20; i++) {
      const t = starTemperatureAt(i / 20);
      expect(t).toBeLessThan(prev);
      expect(t).toBeGreaterThan(STAR_T_AMBIENT_K);
      prev = t;
    }
  });

  it('faz clamp fora de [0,1]', () => {
    expect(starTemperatureAt(-3)).toBeCloseTo(STAR_T0_K, 6);
    expect(starTemperatureAt(9)).toBeCloseTo(starTemperatureAt(1), 6);
  });
});

describe('starRealism — radiância', () => {
  it('vale 1 no nascimento e cai bem abaixo do linear no fim', () => {
    expect(starRadiance(0)).toBeCloseTo(1, 6);
    expect(starRadiance(1)).toBeLessThan(0.2);
  });

  it('decai mais rápido que fade linear no meio da vida (contraste real)', () => {
    expect(starRadiance(0.5)).toBeLessThan(0.5);
  });
});

describe('starRealism — chunks GLSL', () => {
  it('expõe as funções esperadas pelos shaders', () => {
    expect(GLSL_BLACKBODY).toContain('vec3 fxkBlackbody(float kelvin)');
    expect(GLSL_STAR_COOLING).toContain('float fxkStarTemp(');
    expect(GLSL_STAR_COOLING).toContain('float fxkStarRadiance(');
    expect(GLSL_MOTION_STRETCH).toContain('vec2 fxkMotionStretch(');
  });

  it('não contém caracteres não-ASCII (drivers GLSL ES rejeitam)', () => {
    for (const chunk of [GLSL_BLACKBODY, GLSL_STAR_COOLING, GLSL_MOTION_STRETCH]) {
      expect(/[^\x00-\x7F]/.test(chunk)).toBe(false);
    }
  });
});
