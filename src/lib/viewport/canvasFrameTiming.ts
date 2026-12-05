/** Local, bounded canvas frame-interval statistics; not GPU execution timings. */
export interface CanvasFrameTiming {
  fps: number;
  meanMs: number;
  p95Ms: number;
  samples: number;
  measuredAt: number;
}

export class CanvasFrameSampler {
  private intervals: number[] = [];
  private previous: number | null = null;

  reset(): void {
    this.intervals = [];
    this.previous = null;
  }

  record(timestamp: number): void {
    if (!Number.isFinite(timestamp)) return;
    if (this.previous !== null) {
      const interval = timestamp - this.previous;
      if (interval <= 0) return;
      this.intervals.push(interval);
      if (this.intervals.length > 120) this.intervals.shift();
    }
    this.previous = timestamp;
  }

  summarize(): CanvasFrameTiming | undefined {
    const samples = this.intervals.length;
    if (!samples || this.previous === null) return undefined;
    const meanMs = this.intervals.reduce((sum, value) => sum + value, 0) / samples;
    const sorted = [...this.intervals].sort((a, b) => a - b);
    return {
      fps: 1000 / meanMs,
      meanMs,
      p95Ms: sorted[Math.ceil(samples * 0.95) - 1],
      samples,
      measuredAt: this.previous,
    };
  }
}

/** Do not display old values as current when a canvas stops rendering. */
export function isFreshCanvasTiming(value: CanvasFrameTiming | undefined, now: number): value is CanvasFrameTiming {
  return !!value && Number.isFinite(now) && now >= value.measuredAt && now - value.measuredAt <= 2000;
}
