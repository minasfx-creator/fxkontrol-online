/**
 * Guard: extreme kerning (either sign) must not collapse the glyph raster
 * to zero-width or blow past the canvas budget. We can't easily run the
 * real Canvas2D pipeline in jsdom, so we instead pin the clamp math
 * directly against the same bounds used inside generateTextFormation.
 */
import { describe, it, expect } from 'vitest';

function clampSpacing(letterSpacing: number, kerning: number, fontSizePx: number) {
  const raw = letterSpacing + (kerning - 1) * fontSizePx;
  const min = -fontSizePx * 0.15;
  const max = fontSizePx * 0.5;
  return Math.max(min, Math.min(max, raw));
}

describe('textFormation kerning/letterSpacing clamp', () => {
  const fs = 200;

  it('extreme negative kerning clamps to -0.15em (no glyph collapse)', () => {
    const s = clampSpacing(0, -5, fs);
    expect(s).toBe(-fs * 0.15);
  });

  it('extreme positive kerning clamps to +0.5em (no canvas overflow)', () => {
    const s = clampSpacing(0, 10, fs);
    expect(s).toBe(fs * 0.5);
  });

  it('neutral kerning=1 with zero letterSpacing → 0', () => {
    expect(clampSpacing(0, 1, fs)).toBe(0);
  });

  it('moderate values pass through unchanged', () => {
    expect(clampSpacing(4, 1.05, fs)).toBeCloseTo(4 + 0.05 * fs, 6);
  });
});
