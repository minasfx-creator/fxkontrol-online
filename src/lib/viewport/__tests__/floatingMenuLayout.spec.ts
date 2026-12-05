import { describe, expect, it } from 'vitest';
import { boundMenuPosition, snapMenuPosition, boundMobilePanel } from '../floatingMenuLayout';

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

describe('floating menu edge docking', () => {
  const viewport = { width: 800, height: 500 };
  const panel = { width: 300, height: 100 };
  it('snaps near left and bottom edges', () => {
    expect(snapMenuPosition({ x: 20, y: 378 }, viewport, panel)).toEqual({ x: 8, y: 392 });
  });
  it('keeps a freely positioned menu away from edges', () => {
    expect(snapMenuPosition({ x: 150, y: 120 }, viewport, panel)).toEqual({ x: 150, y: 120 });
  });
  it('snaps safely when there is no space for an inset', () => {
    expect(snapMenuPosition({ x: 20, y: 20 }, { width: 100, height: 40 }, panel)).toEqual({ x: 0, y: 0 });
  });
});

describe('mobile floating panel bounds', () => {
  it('reserves bottom navigation space', () => {
    expect(boundMobilePanel({ x: 400, y: 800 }, { width: 360, height: 640 }, { width: 100, height: 180 }, 64)).toEqual({ x: 260, y: 396 });
  });
  it('never returns negative coordinates for oversized panels', () => {
    expect(boundMobilePanel({ x: 5, y: 5 }, { width: 320, height: 180 }, { width: 400, height: 240 }, 64)).toEqual({ x: 0, y: 0 });
  });
  it('handles invalid persisted coordinates', () => {
    expect(boundMobilePanel({ x: NaN, y: Infinity }, { width: 320, height: 640 }, { width: 80, height: 100 }, 64)).toEqual({ x: 0, y: 0 });
  });
});
