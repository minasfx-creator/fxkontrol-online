import { describe, it, expect } from 'vitest';
import { getAllEffects } from '@/data/effectsLibraries/resolveEffect';
import { getEffectById } from '@/data/effectLibraryMap';
import type { Effect } from '@/data/effectLibrary';
import { getBreakHeight, getTypedPrefire, type FinalePartType } from '@/lib/pyroPhysics';
import { pyroLookOf } from '../pyroLook';
import { buildPyro, pyroEstimate, GLOW_STRIDE, MATTE_STRIDE, type PyroBuildInput } from '../pyroBuild';
import { positionAt, speedForApex, apexHeight, launchVelocity, NO_WIND } from '../pyroMotion';

function input(effect: Effect, over: Partial<PyroBuildInput> = {}): PyroBuildInput {
  const look = pyroLookOf(effect)!;
  const caliber = effect.caliber || 3;
  return {
    look,
    caliber,
    dir: [0, 1, 0],
    heading: 0,
    scale: 1,
    prefire: getTypedPrefire((effect.partType || 'shell') as FinalePartType, caliber, effect.prefire),
    duration: effect.duration || 2,
    height: effect.heightMeters,
    seed: 1234,
    wind: NO_WIND,
    density: 1,
    ...over,
  };
}

/** Flash stars (flag 16) of a buffer: [t0, y]. */
function flashes(buf: Float32Array): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < buf.length; i += GLOW_STRIDE) {
    if (Math.floor(buf[i + 15] / 16) % 2 === 1) out.push([buf[i], buf[i + 5]]);
  }
  return out;
}

function burstRadius(buf: Float32Array, tBurst: number): number {
  // Star speed × drag time ≈ how far stars travel from the break point.
  let max = 0;
  for (let i = 0; i < buf.length; i += GLOW_STRIDE) {
    if (Math.abs(buf[i] - tBurst) > 0.05 || Math.floor(buf[i + 15] / 16) % 2 === 1) continue;
    const v = Math.hypot(buf[i + 8], buf[i + 9], buf[i + 10]);
    max = Math.max(max, v * buf[i + 2]);
  }
  return max;
}

describe('pyroMotion', () => {
  it('launchVelocity lands exactly on the target at the given time', () => {
    const v = launchVelocity([0, 0, 0], [5, 80, -3], 3, 1, { x: 4, z: -2 }, 2.4);
    const p = positionAt([0, 0, 0], v, 3, 1, { x: 4, z: -2 }, 2.4);
    expect(p[0]).toBeCloseTo(5, 6);
    expect(p[1]).toBeCloseTo(80, 6);
    expect(p[2]).toBeCloseTo(-3, 6);
  });

  it('speedForApex inverts apexHeight', () => {
    for (const h of [5, 30, 120]) expect(apexHeight(speedForApex(h, 0.9), 0.9)).toBeCloseTo(h, 3);
  });
});

describe('pyroLook', () => {
  const find = (re: RegExp) => getAllEffects().find(e => re.test(e.name))!;

  it('reads shape, colour change and burn from catalogue names', () => {
    const mine = pyroLookOf(find(/^Mine — Red to Green$/))!;
    expect(mine.kind).toBe('mine');
    expect(mine.changeTo).toBeDefined();
    expect(pyroLookOf(find(/^Peony_ Red Strobe$/))!.mod).toBe('strobe');
    const crown = pyroLookOf(find(/^Crown_ Brocade Gold$/))!;
    expect(crown.shape).toBe('kamuro');
    expect(crown.tail).toBe('brocade');
  });

  it('a pale catalogue swatch gives way to the colour in the name', () => {
    const smoke = pyroLookOf(find(/Monotiro 2" - Fumaça Vermelha$/))!;
    expect(smoke.shape).toBe('smoke');
    expect(smoke.color).toBe('#FF2418');
  });

  it('honours Finale shell presets', () => {
    expect(pyroLookOf(getEffectById('finale-shell-heart')!)!.shape).toBe('heart');
    expect(pyroLookOf(getEffectById('finale-shell-ring')!)!.shape).toBe('ring');
  });

  it('leaves water, flames, CO2, lasers and stage lights to their renderers', () => {
    for (const e of getAllEffects()) {
      if (e.type === 'water' || e.type === 'laser' || e.partType === 'flame') expect(pyroLookOf(e)).toBeNull();
    }
  });

  it('reads cake shots and firing pattern from the name', () => {
    const cake = pyroLookOf(find(/Peony White Shimmer \(4x4\) \(Z-Shape, 16Shots/))!;
    expect(cake.kind).toBe('cake');
    expect(cake.firing).toBe('zigzag');
    expect(cake.shots).toBe(16);
  });
});

describe('buildPyro', () => {
  const peony = getEffectById('peon-01')!;

  it('breaks the shell at its caliber break height, at the prefire time', () => {
    const inp = input(peony);
    const b = buildPyro(inp);
    const breakFlash = flashes(b.heads).find(([t]) => t > 0.5)!;
    expect(breakFlash[0]).toBeCloseTo(inp.prefire, 2);
    expect(breakFlash[1]).toBeCloseTo(getBreakHeight(3), 1);
    expect(b.flashes[0].t).toBeCloseTo(inp.prefire, 2);
  });

  it('a bigger caliber breaks higher and wider', () => {
    const small = buildPyro(input(peony, { caliber: 3, prefire: getTypedPrefire('shell', 3) }));
    const big = buildPyro(input(peony, { caliber: 8, prefire: getTypedPrefire('shell', 8) }));
    expect(big.flashes[0].pos[1]).toBeGreaterThan(small.flashes[0].pos[1] * 2);
    expect(burstRadius(big.heads, getTypedPrefire('shell', 8)))
      .toBeGreaterThan(burstRadius(small.heads, getTypedPrefire('shell', 3)) * 1.5);
  });

  it('is deterministic for a cue', () => {
    const a = buildPyro(input(peony));
    const b = buildPyro(input(peony));
    expect(Array.from(a.heads)).toEqual(Array.from(b.heads));
    expect(a.span).toBe(b.span);
  });

  it('wind carries the smoke downwind', () => {
    const calm = buildPyro(input(peony));
    const windy = buildPyro(input(peony, { wind: { x: 6, z: 0 } }));
    const drift = (m: Float32Array, wind: { x: number; z: number }) => {
      let s = 0;
      for (let i = 0; i < m.length; i += MATTE_STRIDE) {
        s += positionAt([m[i + 4], m[i + 5], m[i + 6]], [m[i + 8], m[i + 9], m[i + 10]], m[i + 2], m[i + 3], wind, 6)[0];
      }
      return s / (m.length / MATTE_STRIDE);
    };
    expect(drift(windy.matte, { x: 6, z: 0 }) - drift(calm.matte, NO_WIND)).toBeGreaterThan(10);
  });

  it('a cake fires its shots across its duration', () => {
    const cake = getAllEffects().find(e => /Peony White Shimmer \(4x4\)/.test(e.name))!;
    const inp = input(cake, { duration: 8 });
    const b = buildPyro(inp);
    const launches = flashes(b.heads).filter(([, y]) => y < 1).map(([t]) => t);
    expect(launches.length).toBe(16);
    expect(Math.max(...launches)).toBeGreaterThan(6.5);
    expect(Math.max(...launches)).toBeLessThan(8);
  });

  it('pyroEstimate matches the full build', () => {
    const inp = input(peony);
    const full = buildPyro(inp);
    const est = pyroEstimate(inp, 'peon-01');
    expect(est.span).toBeCloseTo(full.span, 0);
    expect(est.count).toBeGreaterThan(full.count * 0.5);
    expect(est.count).toBeLessThan(full.count * 2.5);
  });

  it('every catalogue effect it draws builds finite particles', () => {
    let drawn = 0;
    for (const e of getAllEffects()) {
      if (!pyroLookOf(e)) continue;
      drawn++;
      const b = buildPyro(input(e, { density: 0.25 }));
      expect(b.count, e.id).toBeGreaterThan(0);
      expect(Number.isFinite(b.span) && b.span > 0, e.id).toBe(true);
      for (const buf of [b.heads, b.tailed, b.matte]) {
        for (let i = 0; i < buf.length; i++) if (!Number.isFinite(buf[i])) throw new Error(`${e.id}: NaN at ${i}`);
      }
    }
    expect(drawn).toBeGreaterThan(1000);
  });
});
