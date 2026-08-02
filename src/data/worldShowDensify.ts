/**
 * World Show Densifier
 * ────────────────────────────────────────────────────────────────
 * Os presets escritos à mão descrevem apenas os "marcos" do show
 * (aberturas, transições e finale). Um show real de rua tem um
 * *corpo* contínuo de material entre esses marcos — caso contrário
 * a simulação fica com longos vazios e parece pobre.
 *
 * Este módulo enriquece qualquer preset com camadas contínuas,
 * de forma DETERMINÍSTICA (mesmo preset ⇒ mesmo resultado):
 *
 *   Layer 0  bed       mines/comets rasantes (ritmo)
 *   Layer 2  body      shells médios em leque, ritmo musical
 *   Layer 3  accents   efeitos de assinatura (ring, heart, strobe…)
 *   Layer 6  finale    adensamento progressivo nos últimos 12%
 *
 * Nada aqui toca hardware, safety ou workMode — é puramente
 * geração de conteúdo de timeline (design/simulação).
 */
import type { Position, TimelineItem } from '@/types/projectTypes';
import { remapEffect } from './worldShowPresets';

// ── PRNG determinístico ──────────────────────────────────────────
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Paletas por camada ───────────────────────────────────────────
const BED = ['mine-01', 'mine-02', 'mine-03', 'mine-04', 'mine-06', 'comet-01', 'comet-02'];
const BODY_LOW = ['peon-01', 'peon-02', 'peon-03', 'peon-05', 'peon-06', 'peon-07', 'mort-01', 'shell-20'];
const BODY_MID = ['shell-01', 'shell-04', 'shell-06', 'shell-07', 'shell-18', 'mort-02', 'mort-03', 'peon-04', 'peon-08'];
const BODY_HIGH = ['shell-02', 'shell-05', 'shell-17', 'shell-19', 'mort-04', 'shell-03'];
const ACCENTS = ['shell-07', 'shell-15', 'shell-16', 'shell-18', 'shell-20', 'peon-07', 'peon-08'];
const FINALE = ['shell-19', 'shell-17', 'shell-03', 'shell-05', 'mort-04', 'shell-02'];

const MIN_STAGGER = 0.09;
const MAX_ADDED_CUES = 7000;

export interface DensifyOptions {
  duration: number;
  seed: string;
  /** 1 = padrão. >1 adiciona ainda mais material. */
  intensity?: number;
}

interface Emit {
  effectId: string;
  time: number;
  track: number;
  position: Position;
}

export function densifyShow(
  base: { positions: Position[]; timelineItems: TimelineItem[] },
  opts: DensifyOptions,
): { positions: Position[]; timelineItems: TimelineItem[] } {
  const { positions } = base;
  if (positions.length === 0 || opts.duration <= 10) return base;

  const rnd = mulberry32(hashSeed(opts.seed));
  const intensity = opts.intensity ?? 1;
  const duration = opts.duration;
  const finaleStart = duration * 0.88;

  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length) % arr.length];
  const emits: Emit[] = [];
  const push = (effectId: string, time: number, track: number, position: Position) => {
    if (emits.length >= MAX_ADDED_CUES) return;
    if (time < 0 || time > duration - 0.5) return;
    emits.push({ effectId, time, track, position });
  };

  // ── Layer 0 — bed rasante (ritmo contínuo) ─────────────────────
  {
    let t = 4;
    let cursor = 0;
    while (t < finaleStart) {
      const groupSize = Math.max(2, Math.round(positions.length * (0.18 + rnd() * 0.14)));
      const effect = pick(BED);
      for (let i = 0; i < groupSize; i++) {
        const p = positions[(cursor + i) % positions.length];
        push(effect, t + i * MIN_STAGGER, 0, p);
      }
      cursor = (cursor + groupSize) % positions.length;
      t += (3.4 + rnd() * 2.2) / intensity;
    }
  }

  // ── Layer 2 — corpo do show (progressão de calibre) ────────────
  {
    let t = 8;
    let dir = 1;
    while (t < finaleStart) {
      const progress = t / finaleStart; // 0 → 1
      const palette = progress < 0.35 ? BODY_LOW : progress < 0.7 ? BODY_MID : BODY_HIGH;
      const effect = pick(palette);
      // leque cresce ao longo do show: 30% → 85% das posições
      const frac = 0.3 + progress * 0.55;
      const count = Math.max(2, Math.round(positions.length * frac));
      const start = Math.floor(rnd() * positions.length);
      const stagger = Math.max(MIN_STAGGER, (0.34 - progress * 0.18) / intensity);
      for (let i = 0; i < count; i++) {
        const idx = dir > 0 ? start + i : start - i;
        const p = positions[((idx % positions.length) + positions.length) % positions.length];
        push(effect, t + i * stagger, progress < 0.5 ? 2 : 3, p);
      }
      dir = -dir;
      t += (2.6 + rnd() * 2.4) / intensity;
    }
  }

  // ── Layer 3 — acentos de assinatura ────────────────────────────
  {
    let t = 14;
    while (t < finaleStart) {
      const effect = pick(ACCENTS);
      const count = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < count; i++) {
        const p = positions[Math.floor(rnd() * positions.length)];
        push(effect, t + i * 0.22, 4, p);
      }
      t += (7 + rnd() * 6) / intensity;
    }
  }

  // ── Layer 6 — finale progressivo ───────────────────────────────
  {
    let t = finaleStart;
    while (t < duration - 1) {
      const ramp = (t - finaleStart) / Math.max(1, duration - 1 - finaleStart); // 0 → 1
      const effect = pick(FINALE);
      const stagger = Math.max(MIN_STAGGER, 0.22 - ramp * 0.13);
      positions.forEach((p, i) => push(effect, t + i * stagger, 6, p));
      if (rnd() < 0.55) {
        const mine = pick(['mine-05', 'mine-02', 'mine-03']);
        positions.forEach((p) => push(mine, t + 0.4, 0, p));
      }
      t += Math.max(0.9, (2.4 - ramp * 1.4) / intensity);
    }
  }

  const extra: TimelineItem[] = emits.map((e) => ({
    id: crypto.randomUUID(),
    effectId: remapEffect(e.effectId),
    startTime: Math.round(e.time * 100) / 100,
    trackIndex: e.track,
    position: { x: e.position.x, y: e.position.y, z: e.position.z },
    positionId: e.position.id,
  }));

  const timelineItems = [...base.timelineItems, ...extra].sort((a, b) => a.startTime - b.startTime);
  return { positions, timelineItems };
}
