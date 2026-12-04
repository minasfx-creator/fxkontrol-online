/**
 * Source contract for the shared laboratory/editor shell treatment.
 * GPU execution is validated in the preview; JSDOM cannot compile GLSL.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isEnabled, getFlags } from '@/lib/featureFlags';

const SRC = readFileSync(resolve(__dirname, '..', 'FireworkRenderer.tsx'), 'utf8');
const SHADER = readFileSync(resolve(__dirname, '../../../../render/shaders/shellBurstShaders.ts'), 'utf8');

describe('FireworkRenderer — shared velocity stretch, HDR core and thermal fallout', () => {
  it('keeps the original stretch flag available and enabled', () => {
    const flags = getFlags();
    expect(flags).toHaveProperty('r_star_stretch_v2');
    expect(isEnabled('r_star_stretch_v2')).toBe(true);
  });

  it('projects per-star velocity into screen space in the shared vertex shader', () => {
    expect(SRC).toContain("from '@/render/shaders/shellBurstShaders'");
    expect(SHADER).toMatch(/attribute\s+vec3\s+aVelocity/);
    expect(SHADER).toMatch(/varying\s+vec2\s+vScreenDir/);
    expect(SHADER).toContain('position + aVelocity');
  });

  it('uses the shared streak, blackbody cooling and HDR core fragment path', () => {
    expect(SHADER).toContain('fxkStreak');
    expect(SHADER).toContain('fxkBlackbody');
    expect(SHADER).toContain('fxkStarRadiance');
    expect(SHADER).toContain('uCoreHdr');
    expect(SHADER).toContain('physicalColor');
  });

  it('preserves the legacy appearance through the realism uniform fallback', () => {
    expect(SHADER).toContain('mix(legacyDist, realDist, uRealism)');
    expect(SHADER).toContain('mix(thermalColor, physicalColor, uRealism)');
    expect(SRC).toContain('realismOn ? 1 : 0');
  });

  it('allocates and attaches the per-star velocity buffer', () => {
    expect(SRC).toMatch(/vels:\s*new\s+Float32Array\(STAR_COUNT\s*\*\s*3\)/);
    expect(SRC).toContain('attach="attributes-aVelocity"');
    expect(SRC).toContain('particleBuffers.vels');
  });

  it('updates all three velocity components and marks the GPU attribute dirty', () => {
    expect(SRC).toMatch(/particleBuffers\.vels\[i\s*\*\s*3\]/);
    expect(SRC).toMatch(/particleBuffers\.vels\[i\s*\*\s*3\s*\+\s*1\]/);
    expect(SRC).toMatch(/particleBuffers\.vels\[i\s*\*\s*3\s*\+\s*2\]/);
    expect(SRC).toMatch(/velAttr\.needsUpdate\s*=\s*true/);
  });
});
