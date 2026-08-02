/**
 * Balística de cometas e mines (Roman candle / mine bag).
 *
 * Base de referência:
 *  - Harradine & Smith, "Prediction of Aerial Shell and Comet Trajectories
 *    Using SHELLCALC©" (J. Pyrotechnics): modelo de massa pontual com arrasto,
 *    ângulo de morteiro/candle, consumo do cometa (perda de massa) e desvio por
 *    "balloting" (a peça chacoalha no tubo e sai levemente fora do eixo).
 *  - Ohta et al., "Exterior Ballistics of Firework Stars": faíscas destacadas
 *    de uma estrela em voo saem PARA TRÁS em relação ao vetor velocidade, não
 *    em um plano horizontal fixo.
 *
 * O que este módulo garante:
 *  1. O cometa NUNCA nasce apontando para baixo — o eixo de lançamento é
 *     canonizado e clampado a uma elevação fisicamente plausível.
 *  2. Trajetória em forma fechada (arrasto linear), então posição e velocidade
 *     são consistentes entre si em qualquer instante — a cauda sempre aponta
 *     para trás do movimento.
 *  3. Faíscas e fumaça são ejetadas num cone atrás do vetor velocidade.
 */

export const G = 9.81;

/** Coeficiente de arrasto linear equivalente [1/s] para um cometa típico. */
export const COMET_DRAG_K = 0.42;

/**
 * Canoniza o "pitch" recebido da posição/cue para ELEVAÇÃO acima do horizonte.
 *
 * O app carrega duas convenções históricas (elevação-do-horizonte e
 * tilt-fora-da-vertical). Interpretação tolerante:
 *  - pitch > 90 é espelhado (100° → 80°), pitch negativo vira seu módulo;
 *  - valores baixos (< 30°) são lidos como tilt fora da vertical → 90 - v;
 *  - resultado clampado em [minElevationDeg, 90] para nunca apontar ao solo.
 */
export function canonicalElevationDeg(pitchDeg: number, minElevationDeg = 40): number {
  let e = Number.isFinite(pitchDeg) ? pitchDeg : 90;
  if (e < 0) e = -e;
  if (e > 90) e = 180 - e;
  if (e < 30) e = 90 - e;           // convenção tilt-fora-da-vertical
  if (e > 90) e = 90;
  if (e < minElevationDeg) e = minElevationDeg;
  return e;
}

export interface Vec3 { x: number; y: number; z: number }

/**
 * Eixo de lançamento unitário no frame do mundo.
 * `angleOffsetDeg` é a inclinação do tubo dentro do plano do heading (leques de
 * cake/candle): positivo inclina para a direita do azimute.
 */
export function resolveLaunchAxis(
  headingDeg: number,
  pitchDeg: number,
  angleOffsetDeg = 0,
  minElevationDeg = 40,
): Vec3 {
  const elev = canonicalElevationDeg(pitchDeg, minElevationDeg);
  // Tilt total fora da vertical = (90 - elevação) + offset do leque.
  const tilt = ((90 - elev) * Math.PI) / 180;
  const fan = (angleOffsetDeg * Math.PI) / 180;
  const h = -(headingDeg || 0) * Math.PI / 180;

  // Vertical inclinada por `tilt` no plano do heading, depois `fan` lateral.
  const st = Math.sin(tilt), ct = Math.cos(tilt);
  const sf = Math.sin(fan), cf = Math.cos(fan);
  // Base local: forward = -Z (plano do heading), right = +X.
  let x = st * sf * ct + sf * ct;   // componente lateral do leque
  let y = ct * cf;
  let z = -st * cf;
  // Reescreve de forma limpa: tilt no plano ZY, fan no plano XY.
  x = sf * ct;
  y = cf * ct;
  z = -st;
  // Rotação de heading em torno de Y.
  const ch = Math.cos(h), sh = Math.sin(h);
  const rx = x * ch + z * sh;
  const rz = -x * sh + z * ch;
  const len = Math.hypot(rx, y, rz) || 1;
  const out = { x: rx / len, y: y / len, z: rz / len };
  // Rede de segurança: um cometa que sobe nunca tem componente vertical ≤ 0.
  if (out.y < 0.08) {
    out.y = 0.08;
    const l = Math.hypot(out.x, out.y, out.z) || 1;
    out.x /= l; out.y /= l; out.z /= l;
  }
  return out;
}

export interface CometState {
  px: number; py: number; pz: number;
  vx: number; vy: number; vz: number;
  speed: number;
}

/**
 * Massa pontual com arrasto linear, forma fechada:
 *   v(t) = (v0 + g/k)·e^(−kt) − g/k
 *   p(t) = (v0 + g/k)·(1 − e^(−kt))/k − (g/k)·t
 * com g = (0, −G, 0). Estável para qualquer dt (não integra por frame).
 *
 * `burnRate` modela o consumo do cometa (SHELLCALC): a peça perde massa
 * queimando, então o arrasto efetivo cresce ao longo do voo.
 */
export function cometStateAt(
  t: number,
  v0: number,
  axis: Vec3,
  out: CometState,
  k: number = COMET_DRAG_K,
  burnRate = 0.25,
): CometState {
  const tt = Math.max(0, t);
  const ke = Math.max(0.02, k * (1 + burnRate * tt));
  const e = Math.exp(-ke * tt);
  const gk = G / ke;

  const v0x = v0 * axis.x, v0y = v0 * axis.y, v0z = v0 * axis.z;

  out.vx = v0x * e;
  out.vy = (v0y + gk) * e - gk;
  out.vz = v0z * e;

  const s = (1 - e) / ke;
  out.px = v0x * s;
  out.py = (v0y + gk) * s - gk * tt;
  out.pz = v0z * s;

  out.speed = Math.hypot(out.vx, out.vy, out.vz);
  return out;
}

/** Instante do apogeu (vy = 0) para o eixo/velocidade dados. */
export function apexTime(v0: number, axis: Vec3, k: number = COMET_DRAG_K): number {
  const gk = G / k;
  const vy0 = v0 * axis.y;
  if (vy0 <= 0) return 0;
  return Math.log((vy0 + gk) / gk) / k;
}

/**
 * Base ortonormal (right, up) perpendicular a `dir`. Usada para wobble de
 * balloting e para o cone de faíscas atrás da cabeça.
 */
export function perpendicularBasis(dir: Vec3, right: Vec3, up: Vec3): void {
  const ax = Math.abs(dir.x), ay = Math.abs(dir.y), az = Math.abs(dir.z);
  // Escolhe o eixo do mundo menos alinhado a dir para evitar degenerescência.
  let hx = 0, hy = 0, hz = 0;
  if (ay <= ax && ay <= az) hy = 1; else if (ax <= az) hx = 1; else hz = 1;
  // right = normalize(dir × h)
  let rx = dir.y * hz - dir.z * hy;
  let ry = dir.z * hx - dir.x * hz;
  let rz = dir.x * hy - dir.y * hx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  right.x = rx; right.y = ry; right.z = rz;
  // up = dir × right
  up.x = dir.y * rz - dir.z * ry;
  up.y = dir.z * rx - dir.x * rz;
  up.z = dir.x * ry - dir.y * rx;
}

/**
 * Direção de ejeção de uma faísca destacada: cone de meia-abertura
 * `coneRad` ao redor de −v̂ (para trás do movimento).
 */
export function rearwardEjection(
  vel: Vec3,
  azimuth: number,
  coneRad: number,
  out: Vec3,
  right: Vec3,
  up: Vec3,
): void {
  const s = Math.hypot(vel.x, vel.y, vel.z) || 1;
  const bx = -vel.x / s, by = -vel.y / s, bz = -vel.z / s;
  perpendicularBasis({ x: bx, y: by, z: bz }, right, up);
  const sc = Math.sin(coneRad), cc = Math.cos(coneRad);
  const ca = Math.cos(azimuth), sa = Math.sin(azimuth);
  out.x = bx * cc + (right.x * ca + up.x * sa) * sc;
  out.y = by * cc + (right.y * ca + up.y * sa) * sc;
  out.z = bz * cc + (right.z * ca + up.z * sa) * sc;
}

/**
 * Rotaciona um vetor definido em torno de +Y (frame "tubo vertical") para o
 * eixo real do tubo. Usado por mines/candles cujos padrões são gerados na
 * vertical e depois inclinados pelo pitch/heading do tubo.
 */
export function alignYToAxis(
  vx: number, vy: number, vz: number,
  axis: Vec3,
  out: Vec3,
): void {
  // Rotação mínima de +Y para `axis` (fórmula de Rodrigues com k = Y × axis).
  const kx = axis.z, ky = 0, kz = -axis.x;       // (0,1,0) × axis
  const sinT = Math.hypot(kx, ky, kz);
  const cosT = axis.y;
  if (sinT < 1e-6) {
    if (cosT >= 0) { out.x = vx; out.y = vy; out.z = vz; }
    else { out.x = vx; out.y = -vy; out.z = -vz; }
    return;
  }
  const ux = kx / sinT, uy = ky / sinT, uz = kz / sinT;
  const dot = ux * vx + uy * vy + uz * vz;
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;
  out.x = vx * cosT + cx * sinT + ux * dot * (1 - cosT);
  out.y = vy * cosT + cy * sinT + uy * dot * (1 - cosT);
  out.z = vz * cosT + cz * sinT + uz * dot * (1 - cosT);
}

/**
 * Leque planar de mine: converte um ângulo de jato (desvio em graus dentro do
 * plano do leque) num vetor unitário no frame do tubo vertical.
 * `planeRotRad` gira o plano do leque em torno do eixo do tubo.
 */
export function fanJetDir(
  jetAngleDeg: number,
  planeRotRad: number,
  out: Vec3,
): void {
  const a = (jetAngleDeg * Math.PI) / 180;
  const sa = Math.sin(a), ca = Math.cos(a);
  const cp = Math.cos(planeRotRad), sp = Math.sin(planeRotRad);
  out.x = sa * cp;
  out.y = ca;
  out.z = sa * sp;
}
