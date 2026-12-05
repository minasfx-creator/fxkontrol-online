import { describe, expect, it } from 'vitest';
import { boundMenuPosition } from '../floatingMenuLayout';

describe('floating viewport menu bounds', () => {
  const viewport = { width: 800, height: 500 };
  const panel = { width: 300, height: 100 };
  it('preserves positions within the viewport', () => {
    expect(boundMenuPosition({ x: 64, y: 12 }, viewport, panel)).toEqual({ x: 64, y: 12 });
  });
  it('keeps a dragged panel inside all four edges', () => {
    expect(boundMenuPosition({ x: -100, y: 900 }, viewport, panel)).toEqual({ x: 8, y: 392 });
    expect(boundMenuPosition({ x: 900, y: -100 }, viewport, panel)).toEqual({ x: 492, y: 8 });
  });
  it('recovers on resize or oversized content', () => {
    expect(boundMenuPosition({ x: 400, y: 400 }, { width: 250, height: 60 }, panel)).toEqual({ x: 0, y: 0 });
  });
  it('rejects invalid persisted positions', () => {
    expect(boundMenuPosition({ x: NaN, y: Infinity }, viewport, panel)).toEqual({ x: 8, y: 8 });
  });
});
