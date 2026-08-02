/**
 * starRealism — modelo físico compartilhado de brilho/cor/silhueta de estrelas.
 *
 * Substitui as rampas térmicas ad-hoc (mix de cores "chutadas") por três peças
 * com base física, todas determinísticas e sem alocação em runtime:
 *
 *  1. Resfriamento de Newton  — T(t) = Tamb + (T0 − Tamb)·e^(−k·t)
 *     A estrela não muda de cor linearmente com a vida: ela ESFRIA. Isso é o
 *     que separa um ember real de um fade de opacidade.
 *  2. Locus Planckiano        — cor de corpo negro em função de T (K).
 *     Aproximação de Tanner Helland, válida 1000–40000 K, custo trivial no GPU.
 *  3. Silhueta alinhada ao movimento — o sprite estica na direção da velocidade
 *     PROJETADA EM TELA, não no eixo Y do sprite. É o erro clássico que faz o
 *     Finale 3D parecer "bolinhas": estrelas rápidas de perfil ficam redondas.
 *
 * A cor química (VDL/composição) é preservada: o corpo negro modula intensidade
 * e deriva térmica, nunca substitui a identidade cromática do efeito.
 */

/** Temperatura inicial típica de uma estrela em combustão (K). */
export const STAR_T0_K = 2600;
/** Temperatura ambiente / carvão apagado (K). */
export const STAR_T_AMBIENT_K = 900;
/** Constante de resfriamento por unidade de vida normalizada. */
export const STAR_COOLING_K = 2.35;

/**
 * Resfriamento de Newton em vida normalizada (0 = nascimento, 1 = fim).
 * Data-in/data-out, sem estado.
 */
export function starTemperatureAt(
  lifeRatio: number,
  t0 = STAR_T0_K,
  tAmbient = STAR_T_AMBIENT_K,
  k = STAR_COOLING_K,
): number {
  const r = lifeRatio < 0 ? 0 : lifeRatio > 1 ? 1 : lifeRatio;
  return tAmbient + (t0 - tAmbient) * Math.exp(-k * r);
}

/**
 * Luminância radiativa relativa (Stefan–Boltzmann normalizada em T0).
 * Usada para dirigir luz dinâmica e opacidade — decaimento ^4 é o que dá o
 * "flash e some" real, em vez do fade linear que achata o contraste.
 */
export function starRadiance(lifeRatio: number, t0 = STAR_T0_K): number {
  const t = starTemperatureAt(lifeRatio, t0);
  const ratio = t / t0;
  return ratio * ratio * ratio * ratio;
}

/** GLSL: corpo negro (Planckian locus) — retorna RGB linear normalizado. */
export const GLSL_BLACKBODY = `
vec3 fxkBlackbody(float kelvin) {
  float t = clamp(kelvin, 1000.0, 40000.0) / 100.0;
  float r, g, b;
  if (t <= 66.0) {
    r = 1.0;
    g = clamp(0.39008157 * log(max(t, 1.0)) - 0.63184144, 0.0, 1.0);
  } else {
    r = clamp(1.29293618 * pow(max(t - 60.0, 1.0), -0.1332047592), 0.0, 1.0);
    g = clamp(1.12989086 * pow(max(t - 60.0, 1.0), -0.0755148492), 0.0, 1.0);
  }
  if (t >= 66.0) {
    b = 1.0;
  } else if (t <= 19.0) {
    b = 0.0;
  } else {
    b = clamp(0.54320679 * log(t - 10.0) - 1.19625408, 0.0, 1.0);
  }
  return vec3(r, g, b);
}
`;

/** GLSL: resfriamento de Newton + radiância relativa (espelha o TS acima). */
export const GLSL_STAR_COOLING = `
float fxkStarTemp(float lifeRatio, float t0, float tAmb, float k) {
  return tAmb + (t0 - tAmb) * exp(-k * clamp(lifeRatio, 0.0, 1.0));
}
float fxkStarRadiance(float lifeRatio, float t0, float tAmb, float k) {
  float ratio = fxkStarTemp(lifeRatio, t0, tAmb, k) / t0;
  float r2 = ratio * ratio;
  return r2 * r2;
}
`;

/**
 * GLSL: estica a coordenada do sprite ao longo de `dir` (direção de velocidade
 * em espaço de tela, já normalizada). `stretch` = 1 mantém o círculo.
 */
export const GLSL_MOTION_STRETCH = `
vec2 fxkMotionStretch(vec2 coord, vec2 dir, float stretch) {
  vec2 c = coord - vec2(0.5);
  vec2 axis = normalize(dir + vec2(1e-5, 0.0));
  vec2 perp = vec2(-axis.y, axis.x);
  float along = dot(c, axis) / max(stretch, 0.0001);
  float across = dot(c, perp);
  return vec2(0.5) + axis * along + perp * across;
}
`;
