/**
 * Runtime accessor for the per-device render quality profile.
 * Resolved once per page load (screen size + device memory/cores), so every
 * renderer of the session uses the same budget.
 */
import { getDeviceProfile } from '@/lib/deviceCapability';
import { resolveRenderQuality, type RenderQualityProfile } from './sceneFinish';

let cached: RenderQualityProfile | null = null;

export function getRenderQuality(): RenderQualityProfile {
  if (cached) return cached;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return resolveRenderQuality({ viewportWidth: 1280, deviceTier: 'high' });
  }
  cached = resolveRenderQuality({
    viewportWidth: window.innerWidth,
    deviceTier: getDeviceProfile().tier,
  });
  return cached;
}

/** Scales a particle count by the device budget, never below `min`. */
export function scaleParticleCount(count: number, min = 8): number {
  return Math.max(min, Math.round(count * getRenderQuality().particleMultiplier));
}
