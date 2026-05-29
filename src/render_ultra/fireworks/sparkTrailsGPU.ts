/**
 * FX KONTROL · GPU Spark Trails
 * Incandescent spark trail system with history buffer + velocity stretching.
 * Uses instanced line segments for GPU-efficient rendering.
 */

import * as THREE from 'three';

const MAX_TRAIL_POINTS = 32;
const MAX_SPARKS = 2048;

export interface SparkState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.Color;
  life: number;
  maxLife: number;
  size: number;
  trailHistory: THREE.Vector3[];
}

/**
 * Create spark trail geometry — reusable buffer for GPU particle trails.
 * Now includes velocity attribute for Niagara-style velocity stretching.
 */
export function createSparkTrailSystem() {
  const totalVerts = MAX_SPARKS * MAX_TRAIL_POINTS;
  const positions  = new Float32Array(totalVerts * 3);
  const colors     = new Float32Array(totalVerts * 3);
  const opacities  = new Float32Array(totalVerts);
  const velocities = new Float32Array(totalVerts * 3);
  const headRatios = new Float32Array(totalVerts);  // 1=head, 0=tail

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',   new THREE.BufferAttribute(positions,  3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color',      new THREE.BufferAttribute(colors,     3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('opacity',    new THREE.BufferAttribute(opacities,  1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aVelocity',  new THREE.BufferAttribute(velocities, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aHeadRatio', new THREE.BufferAttribute(headRatios, 1).setUsage(THREE.DynamicDrawUsage));

  const material = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute float opacity;
      attribute vec3 color;
      attribute vec3 aVelocity;
      attribute float aHeadRatio;

      uniform float uVelocityStretchFactor;

      varying float vOpacity;
      varying vec3  vColor;
      varying vec2  vVelDir;
      varying float vStretch;
      varying float vHeadRatio;

      void main() {
        vOpacity   = opacity;
        vColor     = color;
        vHeadRatio = aHeadRatio;

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;

        // Transform velocity to view space
        vec3 viewVel = (modelViewMatrix * vec4(aVelocity, 0.0)).xyz;
        float speed  = length(viewVel);

        // Normalized 2D direction for fragment UV alignment
        vVelDir  = speed > 0.001 ? viewVel.xy / speed : vec2(0.0, 1.0);
        vStretch = 1.0 + speed * uVelocityStretchFactor;

        float baseSize = max(1.5, 5.0 * opacity);
        gl_PointSize   = baseSize * vStretch;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vOpacity;
      varying vec3  vColor;
      varying vec2  vVelDir;
      varying float vStretch;
      varying float vHeadRatio;   // 1 = fresh head, 0 = old tail

      // Mitchell-Charity blackbody (1000–12000K)
      vec3 blackbody(float tempK) {
        float t = clamp(tempK, 1000.0, 12000.0) / 100.0;
        float r, g, b;
        if (t <= 66.0) {
          r = 1.0;
          g = clamp(0.390082 * log(t) - 0.631841, 0.0, 1.0);
          b = (t <= 19.0) ? 0.0 : clamp(0.543207 * log(max(t - 10.0, 0.001)) - 1.196254, 0.0, 1.0);
        } else {
          r = clamp(1.292936 * pow(t - 60.0, -0.133205), 0.0, 1.0);
          g = clamp(1.129891 * pow(t - 60.0, -0.075515), 0.0, 1.0);
          b = 1.0;
        }
        return vec3(r, g, b);
      }

      void main() {
        vec2 uv = gl_PointCoord - 0.5;

        // Rotate UV into velocity-aligned frame
        vec2 vT       = vec2(-vVelDir.y, vVelDir.x);
        vec2 uvA      = vec2(dot(uv, vT), dot(uv, vVelDir));

        float s       = max(1.0, vStretch);
        uvA.y        /= s;
        uvA.x        *= s;

        float dist    = length(uvA);
        float distRaw = length(uv);

        float core    = exp(-dist * dist * 72.0);
        float moffat  = 1.0 / (1.0 + distRaw * distRaw * 18.0);
        float corona  = exp(-distRaw * distRaw * 3.2);

        float alpha   = (core + moffat * 0.28 + corona * 0.06) * vOpacity;
        float edge    = 1.0 - smoothstep(0.44, 0.50, dist);

        // ── Thermal color model ──
        // Head: vColor mapped toward ~2800K white-hot (chemical color still shows through)
        // Tail: cools toward 1400K ember-orange via blackbody
        float headT = 2800.0;
        float tailT = 1400.0;
        vec3  bbHead = blackbody(headT);
        vec3  bbTail = blackbody(tailT);

        // Chemical influence: full at mid-life, fades at head (too hot) and tail (exhausted)
        float chemWindow = smoothstep(0.05, 0.35, vHeadRatio) * (1.0 - smoothstep(0.65, 0.95, vHeadRatio));
        vec3  chemical   = mix(bbHead, vColor * 1.8, chemWindow);
        // Final color: lerp from chemical-influenced head to ember tail
        vec3  baseColor  = mix(bbTail, chemical, vHeadRatio);

        vec3 col = baseColor * (moffat * 0.55 + core * 1.65 + corona * 0.04);

        gl_FragColor = vec4(col, alpha * edge);
      }
    `,
    uniforms: {
      uVelocityStretchFactor: { value: 0.28 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  return { points, geometry, positions, colors, opacities, velocities, headRatios };
}

/**
 * Update spark trail — pushes current position into history buffer.
 */
export function updateSparkTrail(spark: SparkState, dt: number, drag: number, gravity: number) {
  spark.velocity.y += gravity * dt;
  spark.velocity.multiplyScalar(1 - drag * dt);
  spark.position.add(spark.velocity.clone().multiplyScalar(dt));
  spark.life -= dt;

  spark.trailHistory.push(spark.position.clone());
  if (spark.trailHistory.length > MAX_TRAIL_POINTS) {
    spark.trailHistory.shift();
  }
}

/**
 * Write spark trail data into GPU buffers.
 * headRatios buffer drives blackbody temperature gradient in the fragment shader.
 */
export function writeSparkTrailsToBuffers(
  sparks: SparkState[],
  positions: Float32Array,
  colors: Float32Array,
  opacities: Float32Array,
  velocities?: Float32Array,
  headRatios?: Float32Array,
) {
  let vertIdx = 0;
  for (let s = 0; s < sparks.length && s < MAX_SPARKS; s++) {
    const spark = sparks[s];
    const trail = spark.trailHistory;
    const lifeRatio = Math.max(0, spark.life / spark.maxLife);

    for (let t = 0; t < MAX_TRAIL_POINTS; t++) {
      const idx = vertIdx * 3;
      if (t < trail.length) {
        const pt = trail[trail.length - 1 - t];
        positions[idx]     = pt.x;
        positions[idx + 1] = pt.y;
        positions[idx + 2] = pt.z;

        const trailFade = 1 - t / trail.length;   // 1 = head, 0 = tail
        opacities[vertIdx] = trailFade * lifeRatio;

        // Pass raw chemical color — shader applies blackbody thermal model on top
        colors[idx]     = spark.color.r;
        colors[idx + 1] = spark.color.g;
        colors[idx + 2] = spark.color.b;

        if (headRatios) headRatios[vertIdx] = trailFade;

        if (velocities) {
          velocities[idx]     = spark.velocity.x;
          velocities[idx + 1] = spark.velocity.y;
          velocities[idx + 2] = spark.velocity.z;
        }
      } else {
        positions[idx]     = 0;
        positions[idx + 1] = -1000;
        positions[idx + 2] = 0;
        opacities[vertIdx] = 0;
        if (headRatios)  headRatios[vertIdx] = 0;
        if (velocities) { velocities[idx] = 0; velocities[idx + 1] = 0; velocities[idx + 2] = 0; }
      }
      vertIdx++;
    }
  }
  return vertIdx;
}
