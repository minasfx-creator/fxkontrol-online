/**
 * Burst-driven ambient LightProbe (flag: r_lightprobe_from_bursts).
 *
 * Modelo: cada burst é tratado como fonte pontual distante; a contribuição
 * ambiente é projetada em harmônicos esféricos de ordem 1 (4 coeficientes,
 * l=0 e l=1) — suficiente para dar direcionalidade ao rebote de luz sem custo
 * de render. Módulo PURO (sem three.js) para ser testável.
 *
 * Coeficientes SH (convenção three.js LightProbe / SphericalHarmonics3):
 *   sh[0] = Y00, sh[1] = Y1-1 (y), sh[2] = Y10 (z), sh[3] = Y11 (x)
 * Apenas os 4 primeiros são escritos; os demais permanecem intocados.
 */

export interface ProbeBurstSample {
  /** Posição do burst em coordenadas de mundo. */
  x: number;
  y: number;
  z: number;
  /** Cor linear 0..1. */
  r: number;
  g: number;
  b: number;
  /** Energia relativa (>= 0). */
  intensity: number;
}

/** Coeficientes SH L1 achatados: [c0.rgb, c1.rgb, c2.rgb, c3.rgb]. */
export type ShL1 = Float32Array;

const SH_C0 = 0.282095; // Y00
const SH_C1 = 0.488603; // Y1m

export function createShL1(): ShL1 {
  return new Float32Array(12);
}

/** Luminância perceptual (Rec.709) ponderada pela intensidade do burst. */
export function burstLuminance(b: ProbeBurstSample): number {
  const lum = 0.2126 * b.r + 0.7152 * b.g + 0.0722 * b.b;
  return Math.max(0, lum) * Math.max(0, b.intensity);
}

/**
 * Seleciona os N bursts mais luminosos (não muta o array de entrada).
 */
export function rankBursts(bursts: ProbeBurstSample[], topN: number): ProbeBurstSample[] {
  if (topN <= 0) return [];
  return [...bursts].sort((a, b) => burstLuminance(b) - burstLuminance(a)).slice(0, topN);
}

/**
 * Acumula os bursts nos coeficientes SH L1 (escreve em `out`, sobrescrevendo).
 * A direção é medida da origem (observador/solo) até o burst.
 */
export function accumulateBurstSH(bursts: ProbeBurstSample[], out: ShL1): ShL1 {
  out.fill(0);
  for (const b of bursts) {
    const w = Math.max(0, b.intensity);
    if (w <= 0) continue;
    const len = Math.hypot(b.x, b.y, b.z) || 1;
    const dx = b.x / len;
    const dy = b.y / len;
    const dz = b.z / len;

    const wr = b.r * w;
    const wg = b.g * w;
    const wb = b.b * w;

    out[0] += SH_C0 * wr;
    out[1] += SH_C0 * wg;
    out[2] += SH_C0 * wb;

    const l1y = SH_C1 * dy;
    const l1z = SH_C1 * dz;
    const l1x = SH_C1 * dx;

    out[3] += l1y * wr; out[4] += l1y * wg; out[5] += l1y * wb;
    out[6] += l1z * wr; out[7] += l1z * wg; out[8] += l1z * wb;
    out[9] += l1x * wr; out[10] += l1x * wg; out[11] += l1x * wb;
  }
  return out;
}

/**
 * Interpolação exponencial framerate-independent entre o SH atual e o alvo.
 * `halfLife` em segundos: tempo para percorrer metade da distância.
 */
export function relaxSH(current: ShL1, target: ShL1, dt: number, halfLife = 0.12): ShL1 {
  const k = halfLife <= 0 ? 1 : 1 - Math.pow(0.5, Math.max(0, dt) / halfLife);
  for (let i = 0; i < current.length; i++) {
    current[i] += (target[i] - current[i]) * k;
  }
  return current;
}

/** Energia escalar do termo ambiente (usada para gate/debug). */
export function shAmbientEnergy(sh: ShL1): number {
  return (sh[0] + sh[1] + sh[2]) / 3;
}
