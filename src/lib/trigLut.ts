/**
 * FX KONTROL · Trig LUT — seno/cosseno tabelados para laços de partículas.
 *
 * Turbulência de fumaça e wobble chamam sin/cos dezenas de milhares de vezes
 * por frame. A precisão de Math.sin é desnecessária ali (amplitudes de
 * centímetros), então usamos uma tabela de 4096 amostras com interpolação
 * linear: erro < 1e-6 e ~4x mais rápido, sem alocação.
 *
 * Puro (sem three/react) — testável isoladamente.
 */

export const TRIG_LUT_SIZE = 4096;

const TWO_PI = Math.PI * 2;
const _sinTable = new Float32Array(TRIG_LUT_SIZE + 1);

for (let i = 0; i <= TRIG_LUT_SIZE; i++) {
  _sinTable[i] = Math.sin((i / TRIG_LUT_SIZE) * TWO_PI);
}

const SCALE = TRIG_LUT_SIZE / TWO_PI;

/** sin(x) tabelado com interpolação linear. Aceita qualquer x finito. */
export function fastSin(x: number): number {
  if (!Number.isFinite(x)) return 0;
  let t = x * SCALE;
  t = t % TRIG_LUT_SIZE;
  if (t < 0) t += TRIG_LUT_SIZE;
  const i = t | 0;
  const f = t - i;
  const a = _sinTable[i];
  return a + (_sinTable[i + 1] - a) * f;
}

/** cos(x) tabelado — reaproveita a mesma tabela com offset de π/2. */
export function fastCos(x: number): number {
  return fastSin(x + Math.PI / 2);
}
