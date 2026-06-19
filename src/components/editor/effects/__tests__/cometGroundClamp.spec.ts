/**
 * Comet ground-clamp regression — guarda contra "comet entra no chão" e
 * "waterfall começa abaixo do solo". Não monta componente React (evita R3F);
 * replica matematicamente a integração de getHeadPos para os dois modos.
 */
import { describe, it, expect } from 'vitest';

const GRAVITY = -9.81;
const ABS_G = Math.abs(GRAVITY);

function upVecFor(launchPitch: number, launchHeading: number) {
  const headingRad = -launchHeading * Math.PI / 180;
  const pitchRad = (90 - launchPitch) * Math.PI / 180;
  const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);
  const ch = Math.cos(headingRad), sh = Math.sin(headingRad);
  return { x: -sp * sh, y: cp, z: -sp * ch };
}

function risingLocalY(prog: number, v0: number, pitch: number, padY: number) {
  const maxT = v0 / ABS_G * 1.5;
  const t = prog * maxT * 0.5;
  const up = upVecFor(pitch, 0);
  const riseDist = Math.max(0, v0 * t * 0.25);
  const worldDrop = 0.5 * ABS_G * t * t * 0.06;
  const localY = up.y * riseDist - worldDrop;
  const groundLocalY = -padY;
  return Math.max(groundLocalY, localY);
}

function waterfallLocalY(prog: number, apex: number, padY: number) {
  const fallT = prog * 1.5;
  const localY = apex - 0.5 * ABS_G * fallT * fallT;
  const groundLocalY = -padY;
  return Math.max(groundLocalY, localY);
}

describe('CometEffect ground clamp (math contract)', () => {
  it('rising never goes below ground (pad y=0)', () => {
    for (let i = 0; i <= 100; i++) {
      const p = i / 100;
      const localY = risingLocalY(p, 60, 85, 0);
      expect(localY).toBeGreaterThanOrEqual(0);
    }
  });

  it('rising on raised pad (y=5) never sinks below world y=0', () => {
    const padY = 5;
    for (let i = 0; i <= 100; i++) {
      const p = i / 100;
      const localY = risingLocalY(p, 60, 85, padY);
      const worldY = padY + localY;
      expect(worldY).toBeGreaterThanOrEqual(0);
    }
  });

  it('waterfall starts at +apex and ends clamped at ground', () => {
    const apex = 18; // caliber 3 * 6
    expect(waterfallLocalY(0, apex, 0)).toBe(apex);
    expect(waterfallLocalY(1, apex, 0)).toBeGreaterThanOrEqual(0);
  });

  it('waterfall is monotonically non-increasing until ground', () => {
    const apex = 18;
    let prev = Infinity;
    for (let i = 0; i <= 100; i++) {
      const y = waterfallLocalY(i / 100, apex, 0);
      expect(y).toBeLessThanOrEqual(prev + 1e-9);
      prev = y;
    }
  });

  it('rising with pitch=45 tilts but still respects ground', () => {
    const up = upVecFor(45, 0);
    expect(up.y).toBeCloseTo(Math.cos(Math.PI / 4), 5);
    expect(up.z).toBeCloseTo(-Math.sin(Math.PI / 4), 5);
    for (let i = 0; i <= 100; i++) {
      expect(risingLocalY(i / 100, 60, 45, 0)).toBeGreaterThanOrEqual(0);
    }
  });
});
