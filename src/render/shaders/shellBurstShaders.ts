/**
 * Shared aerial-shell shaders. The laboratory and the show editor use this
 * exact star, flash and smoke treatment; only their physics clocks differ.
 */
import {
  GLSL_BLACKBODY,
  GLSL_STAR_COOLING,
  GLSL_MOTION_STRETCH,
} from './starRealism';
import { GLSL_STREAK, GLSL_HG_PHASE } from './burstStarLook';

export const BURST_VERTEX = `
  attribute float aLife;
  attribute float aMaxLife;
  attribute float aBrightness;
  attribute vec3 aVelocity;
  
  
  varying float vLife;
  varying float vMaxLife;
  varying float vBrightness;
  varying vec3 vStarColor;
  varying float vSpeed;
  varying vec2 vScreenDir;
  varying float vStretch;
  
  uniform float uTime;
  uniform float uBaseSize;
  uniform float uHDRMultiplier;
  uniform float uCaliberScale;
  uniform float uRealism;
  uniform float uStretchGain;
  
  void main() {
    vLife = aLife;
    vMaxLife = aMaxLife;
    vBrightness = aBrightness;
#ifdef USE_COLOR
    vStarColor = color;
#else
    vStarColor = vec3(1.0);
#endif
    vSpeed = length(aVelocity);
    
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

    // Direcao da velocidade projetada em tela: base da silhueta correta.
    vec4 pHead = projectionMatrix * (modelViewMatrix * vec4(position + aVelocity, 1.0));
    vec4 pTail = projectionMatrix * mvPosition;
    vec2 sHead = pHead.xy / max(abs(pHead.w), 1e-4);
    vec2 sTail = pTail.xy / max(abs(pTail.w), 1e-4);
    vec2 dirScreen = sHead - sTail;
    vec2 dirNorm = length(dirScreen) > 1e-5 ? normalize(dirScreen) : vec2(0.0, 1.0);
    vScreenDir = mix(vec2(0.0, 1.0), dirNorm, uRealism);
    
    // Size: larger at birth, shrinking as star burns out
    float rawRatio = clamp(aLife / aMaxLife, 0.0, 1.0);
    
    // Detonation envelope: burst expands progressively in first 1% of life
    // (fast enough to look like a real shell break, not slow-motion)
    float detonationPhase = smoothstep(0.0, 0.01, rawRatio);
    float burstEnvelope = mix(0.55, 1.0, detonationPhase);
    
    float sizeDecay = mix(1.0, 0.15, pow(rawRatio, 0.8));
    // Slight bloom pulse at birth, modulated by detonation
    float birthPulse = rawRatio < 0.05 ? 1.0 + (1.0 - rawRatio / 0.05) * 0.8 * burstEnvelope : 1.0;

    
    // Estiramento por velocidade: o sprite cresce no eixo longo para caber o
    // traco; o fragment afina o eixo transversal (traco fino, nao bola maior).
    float streak = clamp(vSpeed * 0.05 * uStretchGain, 0.0, 4.0);
    vStretch = 1.0 + streak * uRealism;
    float streakGrow = 1.0 + streak * 0.55 * uRealism;
    gl_PointSize = uBaseSize * sizeDecay * birthPulse * burstEnvelope * streakGrow * (300.0 / -mvPosition.z);
    gl_PointSize = clamp(gl_PointSize, 1.0, (64.0 + uCaliberScale * 8.0) * (1.0 + uRealism));
    
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const BURST_FRAGMENT = `
  varying float vLife;
  varying float vMaxLife;
  varying float vBrightness;
  varying vec3 vStarColor;
  varying float vSpeed;
  varying vec2 vScreenDir;
  varying float vStretch;
  
  uniform float uRealism;
  uniform vec3 uColor;
  uniform vec3 uColor2;
  uniform float uColorChangePoint;
  uniform float uHDRMultiplier;
  uniform float uTime;
  uniform float uThermalSpeed;
  uniform float uMaxEnergy;
  uniform float uCoreHdr;
  uniform float uHeadBias;

  ${GLSL_BLACKBODY}
  ${GLSL_STAR_COOLING}
  ${GLSL_MOTION_STRETCH}
  ${GLSL_STREAK}

  void main() {
    // Velocity-based sprite elongation (Niagara Sprite Alignment -> Velocity)
    float speedFactor = clamp(vSpeed * 0.05, 0.0, 3.0);
    vec2 legacyCoord = gl_PointCoord;
    legacyCoord.y = (legacyCoord.y - 0.5) / (1.0 + speedFactor) + 0.5;
    float legacyDist = length(legacyCoord - vec2(0.5));

    // Realismo: traco fino ao longo da velocidade em tela. gl_PointCoord tem
    // y para baixo; a direcao de tela tem y para cima -> inverte y.
    vec2 pc = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
    vec2 s = fxkStreak(pc, vScreenDir, vStretch);
    // Cabeca (frente) compacta, cauda (tras) longa e esmaecendo.
    float front = step(0.0, s.x);
    vec2 sh = vec2(s.x * mix(1.0, vStretch * (1.0 + uHeadBias), front), s.y);
    float realDist = length(sh);
    float tailFade = mix(1.0, clamp(1.0 + s.x * 2.0, 0.0, 1.0), uHeadBias * (1.0 - front));

    float dist = mix(legacyDist, realDist, uRealism);
    if (dist > 0.5) discard;
    vec2 stretchedCoord = mix(legacyCoord, s + vec2(0.5), uRealism);
    
    float rawRatio = clamp(vLife / vMaxLife, 0.0, 1.0);
    float lifeRatio = clamp(rawRatio * uThermalSpeed, 0.0, 1.0);
    
    // Color-change
    vec3 baseHue = mix(uColor, uColor2, smoothstep(uColorChangePoint - 0.1, uColorChangePoint + 0.1, rawRatio)) * vStarColor;
    
    // Thermal color transition: white-hot -> saturated -> ember -> charcoal
    vec3 whiteHot = mix(vec3(1.0, 0.95, 0.8), baseHue * 1.2 + vec3(0.08), 0.5) * (0.1 + uHDRMultiplier * 0.02);
    vec3 saturated = baseHue * 0.8;
    vec3 ember = vec3(baseHue.r * 0.5 + 0.25, baseHue.g * 0.15 + 0.05, baseHue.b * 0.05);
    vec3 charcoal = vec3(0.12, 0.06, 0.02);
    
    // Corpo negro: T(t) por resfriamento de Newton; cor quimica preservada.
    float bbTemp = fxkStarTemp(lifeRatio, 2600.0, 900.0, 2.35);
    vec3 bbRgb = fxkBlackbody(bbTemp);
    float bbRad = fxkStarRadiance(lifeRatio, 2600.0, 900.0, 2.35);
    vec3 physicalColor = mix(baseHue, baseHue * bbRgb * 1.35 + bbRgb * 0.18, 0.62) * (0.35 + bbRad * 0.9);

    vec3 thermalColor;
    if (lifeRatio < 0.04) {
      thermalColor = mix(whiteHot, saturated, lifeRatio / 0.04);
    } else if (lifeRatio < 0.55) {
      thermalColor = mix(saturated, baseHue * 1.0, (lifeRatio - 0.04) / 0.51);
    } else if (lifeRatio < 0.80) {
      thermalColor = mix(baseHue, ember, (lifeRatio - 0.55) / 0.25);
    } else {
      thermalColor = mix(ember, charcoal, (lifeRatio - 0.80) / 0.20);
    }
    
    thermalColor = mix(thermalColor, physicalColor, uRealism);

    // Soft particle edge -- Gaussian with speed-dependent tightness
    float coreRadius = mix(28.0, 15.0, clamp(speedFactor * 0.3, 0.0, 1.0));
    float coreGlow = exp(-dist * dist * coreRadius);
    float outerGlow = exp(-dist * dist * 10.0);
    float glow = (coreGlow * 0.6 + outerGlow * 0.4) * mix(1.0, tailFade, uRealism);
    
    // Stochastic flicker -- hash-based, non-periodic combustion irregularity
    float flickerHash = fract(sin(dot(vec2(vLife * 31.7 + stretchedCoord.x * 5.3, vBrightness * 17.3 + vSpeed * 0.7), vec2(127.1, 311.7))) * 43758.5453);
    float flickerHash2 = fract(sin(dot(vec2(vLife * 53.1, stretchedCoord.y * 29.7), vec2(269.5, 183.3))) * 43758.5453);
    float flicker = 0.78 + 0.22 * (flickerHash * 0.6 + flickerHash2 * 0.4);
    
    // Opacity fade
    float fadeIn = smoothstep(0.0, 0.03, rawRatio);
    float fadeOut = 1.0 - pow(rawRatio, 1.8);
    // Radiancia ^4 substitui o fade linear: flash forte, apagar rapido.
    float fadeOutPhysical = clamp(fxkStarRadiance(rawRatio, 2600.0, 900.0, 2.35), 0.0, 1.0);
    float fade = mix(fadeOut, fadeOut * (0.35 + 0.65 * fadeOutPhysical), uRealism);
    float alpha = fadeIn * fade * vBrightness * glow * flicker;

    vec3 finalColor = min(thermalColor * glow, vec3(uMaxEnergy));

    // Nucleo HDR: ponto incandescente quase branco na cabeca, acima do teto
    // do corpo para o bloom pegar; some junto com a radiancia da estrela.
    float hotCore = exp(-realDist * realDist * 110.0) * bbRad * uCoreHdr * front * uRealism;
    vec3 coreColor = mix(vec3(1.0, 0.95, 0.84), baseHue + vec3(0.35), 0.25);
    finalColor += min(coreColor * hotCore * (0.9 + uHDRMultiplier * 0.04), vec3(uMaxEnergy * 1.6));
    alpha = max(alpha, hotCore * fadeIn * vBrightness * 0.9);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

// ── Afterglow shader (persistent glow cloud after burst) ────────────

export const AFTERGLOW_FRAGMENT = `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uAfterglowIntensity;
  
  void main() {
    float dist = length(vUv - vec2(0.5)) * 2.0;
    if (dist > 1.0) discard;
    // Nuvem suave sem borda (sprite voltado a camera, nao esfera solida).
    float glow = exp(-dist * dist * 3.5) * (1.0 - dist);
    vec3 warmShift = uColor + vec3(0.1, -0.05, -0.1) * sin(uTime * 0.5);
    float k = uOpacity * uAfterglowIntensity;
    gl_FragColor = vec4(warmShift * glow * k * 3.0, k * glow * 0.5);
  }
`;

// ── Volumetric Smoke Billboard Shader (Niagara SubUV style) ─────────

export const SMOKE_VERTEX = `
  uniform float aAge;
  uniform float aMaxAge;
  uniform float aScale;
  uniform float aSeed;
  
  varying float vAge;
  varying float vMaxAge;
  varying float vSeed;
  varying vec2 vUv;
  varying vec2 vLightDir;
  varying float vCosTheta;
  varying float vLightNear;
  uniform vec3 uBurstWorld;
  
  void main() {
    vAge = aAge;
    vMaxAge = aMaxAge;
    vSeed = aSeed;
    vUv = uv;
    
    // Billboard: always face camera
    vec3 cameraRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cameraUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    
    float lifeRatio = clamp(aAge / aMaxAge, 0.0, 1.0);
    float expansion = aScale * (0.5 + lifeRatio * 3.0);
    
    vec3 vertexPosition = position.x * cameraRight * expansion + position.y * cameraUp * expansion;

    // Retroiluminacao: direcao do puff ate o burst projetada no plano do
    // billboard (lado que encara a luz) + angulo de espalhamento visto pela camera.
    vec3 puffWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 toBurst = uBurstWorld - puffWorld;
    float dBurst = max(length(toBurst), 1e-3);
    vec2 d2 = vec2(dot(toBurst, cameraRight), dot(toBurst, cameraUp));
    vLightDir = length(d2) > 1e-4 ? normalize(d2) : vec2(0.0, 1.0);
    vec3 toCam = normalize(cameraPosition - puffWorld);
    // cos entre a luz que atravessa o puff (burst->puff) e a direcao ate a camera.
    vCosTheta = dot(-toBurst / dBurst, toCam);
    float puffRadius = max(length((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), 1e-3);
    vLightNear = 1.0 / (1.0 + (dBurst / (puffRadius * 3.0)) * (dBurst / (puffRadius * 3.0)));
    vec4 mvPosition = modelViewMatrix * vec4(vertexPosition, 1.0);
    
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const SMOKE_FRAGMENT = `
  varying float vAge;
  varying float vMaxAge;
  varying float vSeed;
  varying vec2 vUv;
  
  uniform vec3 uSmokeColor;
  uniform float uSmokeOpacity;
  uniform float uTime;
  uniform vec3 uBurstLight;
  uniform float uBurstLightEnergy;
  uniform float uBacklight;
  varying vec2 vLightDir;
  varying float vCosTheta;
  varying float vLightNear;

  ${GLSL_HG_PHASE}
  
  // Procedural turbulence noise (GPU-friendly)
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    vec2 shift = vec2(100.0);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.0 + shift;
      a *= 0.5;
    }
    return v;
  }
  
  void main() {
    float lifeRatio = clamp(vAge / vMaxAge, 0.0, 1.0);
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    
    // Soft circular mask with turbulent edge
    float turbulence = fbm(centered * 3.0 + vec2(vSeed * 10.0, uTime * 0.3));
    float edgeSoftness = 0.9 + turbulence * 0.3;
    float mask = smoothstep(edgeSoftness, edgeSoftness - 0.4, dist);
    
    // Internal wisps
    float wisps = fbm(centered * 5.0 + vec2(uTime * 0.15, vSeed * 20.0));
    mask *= 0.6 + wisps * 0.4;
    
    // Fade in/out over lifetime
    float fadeIn = smoothstep(0.0, 0.15, lifeRatio);
    float fadeOut = 1.0 - smoothstep(0.5, 1.0, lifeRatio);
    float alpha = mask * fadeIn * fadeOut * uSmokeOpacity;
    
    // Warm gray tinted by burst color, darkening over time
    vec3 col = mix(uSmokeColor * 0.4 + vec3(0.15), vec3(0.08, 0.06, 0.05), lifeRatio * 0.7);

    // Espalhamento: a fumaca e ILUMINADA pelo burst enquanto ele queima.
    // uBurstLightEnergy segue a mesma curva de radiancia das estrelas, entao
    // o brilho da nuvem cai junto com o efeito (sincronizado com o relogio do show).
    float baseScatter = uBurstLightEnergy * (0.55 + 0.45 * wisps) * (1.0 - lifeRatio * 0.6);
    // Espalhamento frontal (Henyey-Greenstein g=0.55): fumaca entre a camera
    // e o burst brilha forte; borda voltada para o burst ganha contorno claro.
    float phase = fxkHgPhase(vCosTheta, 0.55);
    float facing = clamp(dot(centered, vLightDir) * 0.5 + 0.5, 0.0, 1.0);
    float thin = 1.0 - clamp(mask * 1.6, 0.0, 1.0);
    float rim = facing * facing * (0.35 + 0.65 * thin);
    float inscatter = baseScatter * mix(1.0, (0.35 + 0.4 * phase + 1.1 * rim) * (0.4 + 0.6 * vLightNear), clamp(uBacklight, 0.0, 1.0)) * max(uBacklight, 0.0);
    // Luz quente: o centro do burst e mais branco que a cor quimica.
    vec3 lightCol = mix(uBurstLight, vec3(1.0, 0.9, 0.75), 0.3);
    col += lightCol * inscatter;
    alpha *= 1.0 + inscatter * 0.35;

    gl_FragColor = vec4(col, alpha);
  }
`;

// ── Opening flash sprite (camera-facing, soft HDR core) ─────────────
// Substitui a esfera solida: um clarao curto de abertura, separado das
// estrelas, que some antes delas se espalharem. Dirigido por progress.

export const FLASH_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 cameraRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 cameraUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float scale = length((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    vec3 world = center + (position.x * cameraRight + position.y * cameraUp) * scale;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

export const FLASH_FRAGMENT = `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uIntensity;
  void main() {
    float d = length(vUv - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 40.0);
    float halo = exp(-d * d * 5.0) * (1.0 - d);
    vec3 col = vec3(1.0, 0.96, 0.88) * core * 2.2 + mix(uColor, vec3(1.0, 0.9, 0.75), 0.4) * halo;
    gl_FragColor = vec4(col * uIntensity, (core + halo * 0.6) * uIntensity);
  }
`;

