/**
 * emberTail — Curva canônica de decaimento HDR da cauda de brasas.
 *
 * Referência visual: Finale 3D / FWsim. A brasa não apaga em rampa linear:
 * ela nasce super-brilhante (headroom HDR, o bloom "estoura"), cai rápido nos
 * primeiros 15% de vida e depois arrasta uma cauda longa e fraca até apagar.
 *
 * `hdrEmberTail(lr)` devolve um multiplicador de brilho em [0, ~2.6] para
 * `lr = life / maxLife` ∈ [0,1]:
 *   - base física: pow(1 - lr, 2.4)  → queda radiativa (flag r_hdr_ember_tail)
 *   - flash de nascimento: 1 + 1.6 * exp(-6 * lr)
 *
 * Função pura, sem alocação — segura dentro de useFrame.
 */

/** Decaimento linear legado (fallback quando a flag está OFF). */
export function linearEmberTail(lifeRatio: number): number {
  return Math.max(0, 1 - lifeRatio);
}

/** Decaimento HDR canônico (flag r_hdr_ember_tail ON). */
export function hdrEmberTail(lifeRatio: number): number {
  if (!(lifeRatio > 0)) return lifeRatio <= 0 ? 2.6 : 0;
  if (lifeRatio >= 1) return 0;
  const base = Math.pow(1 - lifeRatio, 2.4);
  const birthFlash = 1 + 1.6 * Math.exp(-6 * lifeRatio);
  return base * birthFlash;
}

/** Seleciona a curva conforme a flag, sem ramificar no call-site. */
export function emberTail(lifeRatio: number, hdr: boolean): number {
  return hdr ? hdrEmberTail(lifeRatio) : linearEmberTail(lifeRatio);
}
