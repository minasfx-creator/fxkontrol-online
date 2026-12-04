/**
 * Balística de estrelas — modelo físico por padrão de burst.
 *
 * Substitui o "arrasto por proxy de sparkSize" por arrasto aerodinâmico real
 * derivado de massa e área frontal:
 *
 *   F_d = ½ · ρ · Cd · A · v²        →  a_d = k · v²,  k = ½·ρ·Cd·A/m  [1/m]
 *
 * `k` é exatamente o parâmetro `drag` de `stepParticle`, então os perfis daqui
 * entram no integrador sem conversão. A massa NÃO é digitada à mão: sai da
 * densidade do grão × volume da esfera, que é o que faz uma estrela de carvão
 * de 14 mm (willow) cair longe e uma faísca de 2 mm (rastro) frear quase na hora.
 *
 * Referências de ordem de grandeza: Weingart, "Pyrotechnics" (composição e
 * diâmetro de estrela por calibre) e Shimizu, "Fireworks: The Art, Science and
 * Technique" (§arrasto de estrelas, ρ_grão ≈ 1.6–1.9 g/cm³).
 */

import type { BurstPattern } from './pyroPhysics';

/** Densidade do ar ao nível do mar, 15 °C [kg/m³]. */
export const AIR_DENSITY = 1.225;

/** Densidade típica de grão de estrela prensada [kg/m³]. */
export const STAR_GRAIN_DENSITY = 1750;

export interface StarPhysicsProfile {
  /** Diâmetro da estrela [m]. */
  starDiameter: number;
  /** Coeficiente de arrasto adimensional (esfera rugosa ≈ 0.45–0.50). */
  dragCoefficient: number;
  /** Densidade do grão [kg/m³] — carvão/titânio pesam mais que estrela de cor. */
  grainDensity: number;
  /** Diâmetro da faísca de rastro [m] — muito menor ⇒ freia muito antes. */
  trailDiameter: number;
  /** Sensibilidade a vento e correntes de ar, 0–1. */
  windInfluence: number;
  /** Aceleração das correntes de ar de baixa frequência [m/s²]. */
  airCurrent: number;
}

/** Massa de uma esfera de grão [kg]. */
export function grainMass(diameter: number, density: number): number {
  const r = diameter / 2;
  return density * (4 / 3) * Math.PI * r * r * r;
}

/** Área frontal [m²]. */
export function frontalArea(diameter: number): number {
  const r = diameter / 2;
  return Math.PI * r * r;
}

/**
 * Coeficiente balístico k [1/m] tal que a_arrasto = k·v².
 * Cresce quando a partícula é pequena (área/massa alta) — por isso faísca de
 * rastro desacelera muito mais rápido que a ogiva principal.
 */
export function ballisticDragK(diameter: number, dragCoefficient: number, density: number): number {
  const m = grainMass(diameter, density);
  if (m <= 0) return 0;
  return (0.5 * AIR_DENSITY * dragCoefficient * frontalArea(diameter)) / m;
}

export function starDragK(profile: StarPhysicsProfile): number {
  return ballisticDragK(profile.starDiameter, profile.dragCoefficient, profile.grainDensity);
}

/** Rastro (carvão/titânio pulverizado): mesma química, grão minúsculo. */
export function trailDragK(profile: StarPhysicsProfile): number {
  return ballisticDragK(profile.trailDiameter, profile.dragCoefficient * 1.25, profile.grainDensity);
}

const DEFAULT_PROFILE: StarPhysicsProfile = {
  starDiameter: 0.010,
  dragCoefficient: 0.47,
  grainDensity: STAR_GRAIN_DENSITY,
  trailDiameter: 0.0020,
  windInfluence: 0.6,
  airCurrent: 0.35,
};

/**
 * Perfil físico por padrão. Só os desvios reais do padrão são declarados —
 * o resto herda DEFAULT_PROFILE.
 */
const PROFILE_OVERRIDES: Partial<Record<BurstPattern, Partial<StarPhysicsProfile>>> = {
  // Estrela de carvão grossa: cai longe, cauda longa, pouco arrasto relativo.
  willow:        { starDiameter: 0.014, grainDensity: 1900, trailDiameter: 0.0026, dragCoefficient: 0.45, airCurrent: 0.5 },
  kamuro:        { starDiameter: 0.015, grainDensity: 1950, trailDiameter: 0.0028, dragCoefficient: 0.45, airCurrent: 0.5 },
  horsetail:     { starDiameter: 0.016, grainDensity: 2000, trailDiameter: 0.0028, dragCoefficient: 0.45, airCurrent: 0.4 },
  brocade:       { starDiameter: 0.013, grainDensity: 1900, trailDiameter: 0.0024, airCurrent: 0.5 },
  brocade_crown: { starDiameter: 0.013, grainDensity: 1900, trailDiameter: 0.0024, airCurrent: 0.5 },
  // Estrela pequena e rápida: queima curta, freia visivelmente no fim.
  dahlia:        { starDiameter: 0.009, grainDensity: 1700, airCurrent: 0.25 },
  crossette:     { starDiameter: 0.011, grainDensity: 1800, airCurrent: 0.3 },
  // Anel: estrela leve, plano fino — arrasto alto mantém o anel "fechado".
  ring:          { starDiameter: 0.008, grainDensity: 1650, airCurrent: 0.2 },
  palm:          { starDiameter: 0.014, grainDensity: 1900, trailDiameter: 0.0026, airCurrent: 0.45 },
  coconut_tree:  { starDiameter: 0.014, grainDensity: 1900, trailDiameter: 0.0026, airCurrent: 0.45 },
};

export function profileForPattern(pattern: BurstPattern): StarPhysicsProfile {
  const o = PROFILE_OVERRIDES[pattern];
  return o ? { ...DEFAULT_PROFILE, ...o } : DEFAULT_PROFILE;
}

/** k de referência (peony) — usado para normalizar contra o slider de drag da cena. */
export const REFERENCE_STAR_DRAG_K = starDragK(DEFAULT_PROFILE);

/**
 * Fator relativo ao peony. Multiplicado pelo `starDrag` da cena preserva o
 * controle do operador e ainda entrega a hierarquia física entre padrões.
 */
export function relativeDragFactor(pattern: BurstPattern): number {
  return starDragK(profileForPattern(pattern)) / REFERENCE_STAR_DRAG_K;
}

export function relativeTrailDragFactor(pattern: BurstPattern): number {
  return trailDragK(profileForPattern(pattern)) / REFERENCE_STAR_DRAG_K;
}

// ── Matrizes de padrão (Pattern Burst System) ───────────────────────

/** Direção 3D unitária. */
export interface BurstDir { sx: number; sy: number; sz: number; theta: number }

/**
 * Anel: estrelas confinadas ao plano equatorial, espaçamento azimutal uniforme
 * (quebra planar do cartucho), com uma leve dispersão fora do plano.
 * `tilt`/`roll` inclinam o disco — anel real quase nunca nasce na horizontal.
 */
export function ringDir(
  i: number,
  count: number,
  tilt: number,
  roll: number,
  planeJitter = 0.03,
): BurstDir {
  const theta = (i / Math.max(1, count)) * Math.PI * 2;
  // Plano equatorial local (Y = normal do disco).
  const lx = Math.cos(theta);
  const ly = (Math.random() - 0.5) * 2 * planeJitter;
  const lz = Math.sin(theta);
  // Rx(tilt) · Rz(roll) — inclina o disco inteiro.
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const ty = ly * ct - lz * st;
  const tz = ly * st + lz * ct;
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const sx = lx * cr - ty * sr;
  const sy = lx * sr + ty * cr;
  return { sx, sy, sz: tz, theta };
}

/**
 * Willow/palm: poucas ogivas principais, cada uma carregando um cacho de
 * estrelas. É o que produz caudas grossas e distintas em vez de névoa uniforme.
 */
export function ogiveCount(starCount: number, ratio = 0.16, min = 8): number {
  return Math.max(min, Math.round(starCount * ratio));
}

/** Índice da ogiva a que a estrela `i` pertence (distribuição balanceada). */
export function ogiveIndex(i: number, ogives: number): number {
  return i % ogives;
}

// ── Correntes de ar atmosféricas ────────────────────────────────────

/**
 * Campo de ruído de baixa frequência (soma de senos defasados) que simula
 * correntes de ar. Determinístico, sem alocação, ~6 trigonométricas — barato o
 * bastante para milhares de partículas por frame.
 *
 * `out` é preenchido com uma aceleração normalizada em [-1, 1] por eixo;
 * multiplique por `profile.airCurrent` (m/s²) antes de integrar.
 */
export function atmosphericCurl(
  x: number,
  y: number,
  z: number,
  t: number,
  out: [number, number, number],
): void {
  const F = 0.045;  // ~22 m de comprimento de onda — corrente, não turbulência
  const T = 0.21;   // deriva lenta no tempo
  out[0] = Math.sin(y * F + t * T) * Math.cos(z * F * 0.7 - t * T * 0.6);
  // Componente vertical mais fraca: ar sobe/desce menos do que anda.
  out[1] = Math.sin(z * F * 0.8 + t * T * 0.5) * Math.cos(x * F - t * T * 0.4) * 0.35;
  out[2] = Math.sin(x * F * 0.9 - t * T * 0.7) * Math.cos(y * F * 1.1 + t * T * 0.3);
}

// ── Spin residual do morteiro (shell spin) ──────────────────────────

/**
 * Uma bomba lançada por morteiro chega ao apogeu girando: o tubo imprime
 * rotação (assimetria de carga de elevação + atrito na parede) e nada no voo
 * a remove por completo. Consequências visuais reais:
 *
 *  1. O eixo do padrão não é o eixo do mundo — o buquê nasce inclinado.
 *  2. A quebra transfere momento angular às estrelas: cada estrela ganha uma
 *     componente tangencial ω × r, o que "varre" o buquê (efeito espiral leve).
 *  3. A carga de rompimento nunca é simétrica: um lado sai mais rápido que o
 *     outro (gradiente ao longo do eixo de giro), o que quebra a esfera perfeita.
 */
export interface ShellSpinState {
  /** Eixo unitário de rotação (herdado do tubo). */
  ax: number; ay: number; az: number;
  /** Velocidade angular residual [rad/s] — ordem de 3–12 rad/s em campo. */
  omega: number;
  /** Orientação do padrão no apogeu. */
  yaw: number; pitch: number; roll: number;
  /** Assimetria da quebra, 0–1 (0 = simétrica ideal). */
  asymmetry: number;
}

/** Sorteia um estado de giro plausível para um disparo. */
export function randomShellSpin(rand: () => number = Math.random): ShellSpinState {
  // Eixo próximo da vertical (o tubo aponta pra cima) com desvio realista.
  const tiltAz = rand() * Math.PI * 2;
  const tiltAmt = (0.10 + rand() * 0.35);   // ~6°..26° fora da vertical
  const st = Math.sin(tiltAmt), ct = Math.cos(tiltAmt);
  return {
    ax: st * Math.cos(tiltAz),
    ay: ct,
    az: st * Math.sin(tiltAz),
    omega: (3 + rand() * 9) * (rand() < 0.5 ? -1 : 1),
    yaw: (rand() - 0.5) * Math.PI * 2,
    pitch: (rand() - 0.5) * (Math.PI / 4),
    roll: (rand() - 0.5) * (Math.PI / 3),
    asymmetry: 0.06 + rand() * 0.14,
  };
}

/**
 * Componente tangencial v_t = ω × r, com r = direção da estrela × raio efetivo.
 * `radius` é o raio da esfera de estrelas na quebra [m] (~0.05–0.12 m).
 * Escreve em `out` (sem alocação).
 */
export function spinTangentialVelocity(
  spin: ShellSpinState,
  sx: number, sy: number, sz: number,
  radius: number,
  out: [number, number, number],
): void {
  const rx = sx * radius, ry = sy * radius, rz = sz * radius;
  const wx = spin.ax * spin.omega, wy = spin.ay * spin.omega, wz = spin.az * spin.omega;
  out[0] = wy * rz - wz * ry;
  out[1] = wz * rx - wx * rz;
  out[2] = wx * ry - wy * rx;
}

/**
 * Ganho de velocidade por assimetria de quebra: estrelas do lado "para onde a
 * carga empurrou" saem mais rápidas. Projeção no eixo de giro dá o gradiente.
 */
export function asymmetryGain(
  spin: ShellSpinState,
  sx: number, sy: number, sz: number,
): number {
  const dot = sx * spin.ax + sy * spin.ay + sz * spin.az;
  return 1 + spin.asymmetry * dot;
}
