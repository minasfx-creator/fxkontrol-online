import { describe, it, expect } from 'vitest';
import {
  analyzeSeries,
  linearSlope,
  worstRisk,
  ImpedanceTelemetryBuffer,
  MAX_SAMPLES,
} from '@/lib/igniterImpedanceTelemetry';

const t0 = 1_700_000_000_000;
const series = (vals: number[], stepMs = 1000) =>
  vals.map((ohms, i) => ({ ohms, at: t0 + i * stepMs }));

describe('igniterImpedanceTelemetry', () => {
  it('slope zero em série estável', () => {
    expect(linearSlope(series([25, 25, 25, 25]))).toBeCloseTo(0, 6);
  });

  it('classifica NOMINAL em igniter saudável estável', () => {
    const a = analyzeSeries(0, series([25, 25.1, 24.9, 25]));
    expect(a.risk).toBe('NOMINAL');
  });

  it('detecta PRE_SHORT antes de cruzar o limiar', () => {
    const a = analyzeSeries(3, series([20, 15, 10, 5, 2.5]));
    expect(a.risk).toBe('PRE_SHORT');
    expect(a.ohms).toBeGreaterThan(0.5);
    expect(a.secondsToShort).not.toBeNull();
    expect(a.secondsToShort!).toBeLessThan(20);
  });

  it('SHORT confirmado tem prioridade sobre tendência', () => {
    expect(analyzeSeries(1, series([10, 5, 0.2])).risk).toBe('SHORT');
  });

  it('OPEN acima de 200 Ω', () => {
    expect(analyzeSeries(2, series([30, 120, 999])).risk).toBe('OPEN');
  });

  it('DRIFT quando desvia >15% sem tendência crítica', () => {
    const a = analyzeSeries(4, series([25, 25, 26, 27, 30]));
    expect(a.risk).toBe('DRIFT');
  });

  it('UNKNOWN sem amostras', () => {
    expect(analyzeSeries(5, []).risk).toBe('UNKNOWN');
  });

  it('worstRisk escolhe o pior', () => {
    expect(
      worstRisk([
        analyzeSeries(0, series([25, 25, 25])),
        analyzeSeries(1, series([20, 15, 10, 5, 2.5])),
      ]),
    ).toBe('PRE_SHORT');
  });

  it('buffer respeita o ring de MAX_SAMPLES', () => {
    const b = new ImpedanceTelemetryBuffer();
    for (let i = 0; i < MAX_SAMPLES + 10; i++) b.push(7, 25, t0 + i * 100);
    expect(b.series(7).length).toBe(MAX_SAMPLES);
    expect(b.analyzeAll()).toHaveLength(1);
    b.clear();
    expect(b.analyzeAll()).toHaveLength(0);
  });
});
