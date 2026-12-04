import { describe, it, expect } from 'vitest';
import { stepParticle, type ParticleState } from '../pyroPhysics';

function star(y: number, vy: number): ParticleState {
  return { x: 0, y, z: 0, vx: 0, vy, vz: 0, life: 0, maxLife: 3, brightness: 1 } as ParticleState;
}

describe('stepParticle — chão no referencial do burst', () => {
  it('estrela abaixo do ponto de abertura continua caindo quando o chão está 100 m abaixo', () => {
    const p = star(0, -20);
    for (let i = 0; i < 30; i++) stepParticle(p, 1 / 60, [0, 0, 0], 0, { groundY: -100 });
    expect(p.y).toBeLessThan(-5);
  });

  it('sem groundY o chão continua em 0 (referencial de mundo)', () => {
    const p = star(0.1, -20);
    stepParticle(p, 0.1, [0, 0, 0], 0);
    expect(p.y).toBe(0);
  });

  it('estrela nunca atravessa o chão local', () => {
    const p = star(-99.9, -50);
    stepParticle(p, 0.1, [0, 0, 0], 0, { groundY: -100 });
    expect(p.y).toBe(-100);
  });
});
