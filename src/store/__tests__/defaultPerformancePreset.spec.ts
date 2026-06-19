/**
 * Boot-state contract: app inicia em qualityPreset 'performance' para garantir
 * FPS estável no primeiro frame antes de qualquer interação do usuário.
 */
import { describe, it, expect } from 'vitest';
import { useSceneStore, QUALITY_PRESETS } from '@/store/useSceneStore';

describe('useSceneStore — performance boot default', () => {
  it('starts with qualityPreset = performance', () => {
    expect(useSceneStore.getState().qualityPreset).toBe('performance');
  });

  it('initial settings carry the performance overrides (no flash of high-quality)', () => {
    const s = useSceneStore.getState().settings;
    const perf = QUALITY_PRESETS.performance.settings;
    expect(s.particleDensity).toBe(perf.particleDensity);
    expect(s.bloomStrength).toBe(perf.bloomStrength);
    expect(s.shadowsEnabled).toBe(perf.shadowsEnabled);
    expect(s.ssaoEnabled).toBe(perf.ssaoEnabled);
    expect(s.godRaysEnabled).toBe(perf.godRaysEnabled);
  });

  it('resetToDefault restores performance preset', () => {
    useSceneStore.getState().applyQualityPreset('realistic');
    expect(useSceneStore.getState().qualityPreset).toBe('realistic');
    useSceneStore.getState().resetToDefault();
    expect(useSceneStore.getState().qualityPreset).toBe('performance');
  });
});
