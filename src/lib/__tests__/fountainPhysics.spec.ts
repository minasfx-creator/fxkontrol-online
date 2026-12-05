import { describe, expect, it } from 'vitest';
import {
  G, apexHeight, flightTime, heightAt, horizontalAt, impactLeadTime, isInSprayZone, jetHeightAfter,
  launchSpeedForHeight, leanAt, ledBrightness, servoLean, servoTravelTime, sprayZone, swingPeakRate,
} from '../fountainPhysics';

describe('jet ballistics', () => {
  it('solves the launch speed for the Pampulha heights (12 m line, 25 m central)', () => {
    for (const h of [7, 12, 25]) {
      const v = launchSpeedForHeight(h);
      expect(apexHeight(v)).toBeCloseTo(h, 3);
      // drag means more speed than the vacuum value √(2gh)
      expect(v).toBeGreaterThan(Math.sqrt(2 * G * h));
    }
  });

  it('returns to the water after the flight time and peaks above zero', () => {
    const v = launchSpeedForHeight(12);
    const tf = flightTime(v);
    expect(heightAt(v, tf)).toBeCloseTo(0, 3);
    expect(heightAt(v, tf / 2)).toBeGreaterThan(5);
  });

  it('drifts a droplet downwind', () => {
    expect(horizontalAt(0, 3, 0.35, 5)).toBeGreaterThan(12);
    expect(horizontalAt(2, 3, 2.6, 0)).toBeLessThan(2 * 3);
  });
});

describe('pump latency', () => {
  it('reaches 90 % of the height exactly at the ramp time', () => {
    expect(jetHeightAfter(0.35, 12, 0.35) / 12).toBeCloseTo(0.9, 2);
    expect(jetHeightAfter(2, 25, 2) / 25).toBeCloseTo(0.9, 2);
    expect(jetHeightAfter(0.1, 25, 2)).toBeLessThan(3);
    expect(impactLeadTime(1.8)).toBe(1.8);
  });
});

describe('servo X nozzles', () => {
  it('moves at 40°/s: −3° → −30° takes about 0.7 s', () => {
    expect(servoTravelTime(-3, -30)).toBeCloseTo(0.675, 3);
    expect(servoLean(0.3, -3, -30)).toBeCloseTo(-15, 5);
    expect(servoLean(2, -3, -30)).toBe(-30);
  });

  it('adds the hourglass sway (8° ± 5°, 3.4 s) inside the servo limit', () => {
    const m = { leanFrom: 8, leanTo: 8, swingDeg: 5, swingPeriod: 3.4 };
    expect(leanAt(3.4 / 4, m)).toBeCloseTo(13, 5);
    expect(swingPeakRate(5, 3.4)).toBeLessThan(40);
  });
});

describe('LED and spray', () => {
  it('is brightest at the base and fades with height', () => {
    expect(ledBrightness(0)).toBeCloseTo(1, 5);
    expect(ledBrightness(1)).toBeLessThan(0.3);
    expect(ledBrightness(0.5)).toBeLessThan(ledBrightness(0.2));
  });

  it('pushes the 25 m spray onto a barge downwind but not upwind', () => {
    // wind from the west blowing east (90°): barge 40 m east is wet, 40 m west is dry
    const zone = sprayZone({ x: 0, z: 0 }, 25, 6, 90);
    expect(zone.length).toBeGreaterThan(40);
    expect(isInSprayZone({ x: 40, z: 0 }, zone)).toBe(true);
    expect(isInSprayZone({ x: -40, z: 0 }, zone)).toBe(false);
    expect(isInSprayZone({ x: 40, z: 40 }, zone)).toBe(false);
  });

  it('keeps a small round zone when calm', () => {
    const zone = sprayZone({ x: 0, z: 0 }, 12, 0, 0);
    expect(isInSprayZone({ x: 2, z: 2 }, zone)).toBe(true);
    expect(isInSprayZone({ x: 10, z: 0 }, zone)).toBe(false);
  });
});
