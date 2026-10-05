import { describe, expect, it, vi } from 'vitest';
import {
  BURST_LAB_MARKERS,
  BURST_LAB_PRESETS,
  BURST_LAB_STORAGE_KEY,
  clampBurstLabProgress,
  createBurstLabSeed,
  loadBurstLabSettings,
  saveBurstLabSettings,
  swapBurstLabPresets,
} from '@/lib/burstLabCalibration';

describe('Burst Lab calibration', () => {
  it('exposes the four exact synchronized capture markers', () => {
    expect(BURST_LAB_MARKERS).toEqual([0.25, 0.5, 0.75, 1]);
  });

  it('keeps both named presets local and distinct', () => {
    expect(BURST_LAB_PRESETS['finale-reference'].label).toBe('Finale Reference');
    expect(BURST_LAB_PRESETS['field-realistic'].label).toBe('Field Realistic');
    expect(BURST_LAB_PRESETS['field-realistic'].calibration.dragMultiplier)
      .toBeGreaterThan(BURST_LAB_PRESETS['finale-reference'].calibration.dragMultiplier);
  });

  it('persists caliber and side assignments safely', () => {
    const setItem = vi.fn();
    const settings = { caliber: 8, pattern: 'ring' as const, leftPreset: 'field-realistic' as const, rightPreset: 'finale-reference' as const };
    saveBurstLabSettings(settings, { setItem });
    expect(setItem).toHaveBeenCalledWith(BURST_LAB_STORAGE_KEY, JSON.stringify(settings));
    const getItem = vi.fn(() => JSON.stringify(settings));
    expect(loadBurstLabSettings({ getItem })).toEqual(settings);
  });

  it('clamps the canonical clock and swaps only the presets', () => {
    expect(clampBurstLabProgress(-1)).toBe(0);
    expect(clampBurstLabProgress(1.4)).toBe(1);
    const original = { caliber: 5, pattern: 'willow' as const, leftPreset: 'finale-reference' as const, rightPreset: 'field-realistic' as const };
    expect(swapBurstLabPresets(original)).toEqual({ ...original, leftPreset: 'field-realistic', rightPreset: 'finale-reference' });
  });

  it('generates one deterministic seed shared by A and B', () => {
    expect(createBurstLabSeed('peony', 6, 3)).toBe(createBurstLabSeed('peony', 6, 3));
    expect(createBurstLabSeed('peony', 6, 3)).not.toBe(createBurstLabSeed('peony', 6, 4));
  });
});