import { describe, it, expect, vi, beforeEach } from 'vitest';

const toastError = vi.fn();
vi.spyOn(console, 'error').mockImplementation(() => {});
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }));

import { waveformPeaks, describeAudioFailure, reportAudioFailure } from '../audioTrack';

const buffer = (samples: number[], duration: number) => ({
  duration,
  getChannelData: () => Float32Array.from(samples),
});

describe('waveformPeaks', () => {
  it('gives two bars per pixel of mean absolute amplitude', () => {
    const peaks = waveformPeaks(buffer([1, -1, 0.5, -0.5], 1), 1);
    expect(Array.from(peaks)).toEqual([1, 0.5]);
  });
  it('never divides by zero on a tiny buffer at high zoom', () => {
    const peaks = waveformPeaks(buffer([0.2, -0.4], 1), 500);
    expect(peaks.length).toBe(2);
    expect(Array.from(peaks).every(Number.isFinite)).toBe(true);
  });
  it('handles an empty buffer', () => {
    expect(Array.from(waveformPeaks(buffer([], 0), 40))).toEqual([0]);
  });
});

describe('audio failures', () => {
  beforeEach(() => toastError.mockClear());

  it('stays quiet when play() is merely interrupted', () => {
    expect(describeAudioFailure('play', new DOMException('x', 'AbortError'))).toBeNull();
    reportAudioFailure('play', new DOMException('x', 'AbortError'));
    expect(toastError).not.toHaveBeenCalled();
  });
  it('explains a blocked autoplay', () => {
    expect(describeAudioFailure('play', new DOMException('x', 'NotAllowedError'))).toMatch(/bloqueou/);
  });
  it('explains media errors by code', () => {
    expect(describeAudioFailure('load', { code: 4 })).toMatch(/não suportado/);
    expect(describeAudioFailure('load', { code: 2 })).toMatch(/conexão/);
    expect(describeAudioFailure('load', null)).toMatch(/carregar/);
  });
  it('shows one toast that repeated failures update', () => {
    reportAudioFailure('load', { code: 2 });
    reportAudioFailure('load', { code: 2 });
    const ids = toastError.mock.calls.map((c) => (c[1] as { id: string }).id);
    expect(new Set(ids).size).toBe(1);
  });
});
