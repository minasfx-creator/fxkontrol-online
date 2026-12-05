/**
 * Adaptive visual resolution. Measure frame time, ignore suspension gaps,
 * and use hysteresis compatible with ordinary 60 Hz displays.
 */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

interface Props {
  minDpr?: number;
  maxDpr?: number;
  onChange?: (dpr: number) => void;
}

export function AdaptiveDPRController({ minDpr = 1, maxDpr = 1.75, onChange }: Props) {
  const setDpr = useThree((s) => s.setDpr);
  const gl = useThree((s) => s.gl);
  const floor = Number.isFinite(minDpr) ? Math.max(0.25, minDpr) : 1;
  const ceiling = Number.isFinite(maxDpr) ? Math.max(floor, maxDpr) : Math.max(floor, 1.75);
  const dpr = useRef(1);
  const last = useRef(0);
  const mean = useRef(0);
  const samples = useRef(0);
  const low = useRef(0);
  const high = useRef(0);
  const cooldown = useRef(0);
  const callback = useRef(onChange);
  useEffect(() => { callback.current = onChange; }, [onChange]);

  useEffect(() => {
    const current = gl.getPixelRatio();
    const next = Math.min(ceiling, Math.max(floor, current));
    dpr.current = next;
    if (next !== current) setDpr(next);
    callback.current?.(next);
    last.current = 0;
    mean.current = 0;
    samples.current = 0;
    low.current = high.current = cooldown.current = 0;
  }, [gl, setDpr, floor, ceiling]);

  useFrame(() => {
    const now = performance.now();
    const dt = now - last.current;
    const first = last.current === 0;
    last.current = now;
    if (first || dt > 500 || dt <= 0 || document.hidden) {
      mean.current = samples.current = low.current = high.current = 0;
      return;
    }
    mean.current = samples.current === 0 ? dt : mean.current * 0.95 + dt * 0.05;
    samples.current = Math.min(60, samples.current + 1);
    if (samples.current < 30) return;
    if (now < cooldown.current) return;
    const fps = 1000 / mean.current;
    let next = dpr.current;
    if (fps < 35) {
      high.current = 0;
      low.current += dt;
      if (low.current >= 2000) {
        next = Math.max(floor, dpr.current - 0.25);
        low.current = 0;
      }
    } else if (fps >= 55) {
      low.current = 0;
      high.current += dt;
      if (high.current >= 4000) {
        next = Math.min(ceiling, dpr.current + 0.25);
        high.current = 0;
      }
    } else {
      low.current = high.current = 0;
    }
    if (next !== dpr.current) {
      dpr.current = next;
      setDpr(next);
      callback.current?.(next);
      cooldown.current = now + 2000;
      low.current = high.current = 0;
    }
  });

  return null;
}

export default AdaptiveDPRController;
