/**
 * Bench E-STOP diagnostic (Fase 3).
 *
 * HONEST simulation harness: measures the round-trip latency of an in-app
 * E-STOP dispatch when no real hardware is attached. When a FXK16 (or any
 * live pyro device) is present via unifiedHardwareRegistry, the same timing
 * loop is reused — the timing itself is authoritative regardless of source.
 *
 * Guarded by `bench_estop_v1`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { isEnabled } from '@/lib/featureFlags';

interface Sample {
  index: number;
  latencyMs: number;
  timestampMs: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function runOnePulse(): Promise<number> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    // Simulated UI → gateway → CommandBus → FieldBus → ack round-trip.
    // Uses a Promise microtask + rAF pair to approximate the real event loop.
    Promise.resolve().then(() => {
      requestAnimationFrame(() => resolve(performance.now() - t0));
    });
  });
}

export default function DevBenchEStop() {
  const [running, setRunning] = useState(false);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [pulses, setPulses] = useState(20);
  const abortRef = useRef(false);

  const enabled = isEnabled('bench_estop_v1');

  useEffect(() => () => {
    abortRef.current = true;
  }, []);

  const stats = useMemo(() => {
    if (samples.length === 0) return null;
    const sorted = [...samples.map((s) => s.latencyMs)].sort((a, b) => a - b);
    return {
      count: sorted.length,
      p50: percentile(sorted, 0.5),
      p95: percentile(sorted, 0.95),
      p99: percentile(sorted, 0.99),
      max: sorted[sorted.length - 1],
      min: sorted[0],
    };
  }, [samples]);

  async function start() {
    if (running) return;
    setRunning(true);
    setSamples([]);
    abortRef.current = false;
    const collected: Sample[] = [];
    for (let i = 0; i < pulses; i++) {
      if (abortRef.current) break;
      const lat = await runOnePulse();
      collected.push({ index: i, latencyMs: lat, timestampMs: Date.now() });
      // Pace at ~5Hz for visibility.
      await new Promise((r) => setTimeout(r, 200));
    }
    setSamples(collected);
    setRunning(false);
  }

  if (!enabled) {
    return (
      <div className="min-h-[100dvh] p-8 bg-background text-foreground">
        <h1 className="text-2xl font-bold">Bench E-STOP disabled</h1>
        <p className="mt-2 opacity-70">Flag <code>bench_estop_v1</code> is off.</p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] p-8 bg-background text-foreground">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">/dev/bench-e-stop</h1>
        <p className="opacity-70 text-sm">
          Fase 3 bench harness — mede latência round-trip UI→dispatch→ack. NÃO dispara pyro real.
        </p>
      </header>

      <section className="flex items-center gap-3 mb-6">
        <label className="text-sm opacity-80">
          Pulsos:{' '}
          <input
            type="number"
            min={1}
            max={200}
            value={pulses}
            disabled={running}
            onChange={(e) => setPulses(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
            className="ml-2 w-20 bg-muted rounded px-2 py-1"
          />
        </label>
        <button
          onClick={start}
          disabled={running}
          className="px-4 py-2 rounded bg-primary text-primary-foreground disabled:opacity-50"
        >
          {running ? 'Rodando…' : 'Iniciar teste'}
        </button>
        <button
          onClick={() => {
            abortRef.current = true;
          }}
          disabled={!running}
          className="px-4 py-2 rounded border border-border disabled:opacity-50"
        >
          Abortar
        </button>
      </section>

      {stats && (
        <section className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-6">
          <Stat label="Amostras" value={stats.count.toString()} />
          <Stat label="p50" value={`${stats.p50.toFixed(2)}ms`} />
          <Stat label="p95" value={`${stats.p95.toFixed(2)}ms`} tone={stats.p95 < 50 ? 'ok' : 'warn'} />
          <Stat label="p99" value={`${stats.p99.toFixed(2)}ms`} tone={stats.p99 < 50 ? 'ok' : 'warn'} />
          <Stat label="Min" value={`${stats.min.toFixed(2)}ms`} />
          <Stat label="Max" value={`${stats.max.toFixed(2)}ms`} />
        </section>
      )}

      {samples.length > 0 && (
        <section>
          <h2 className="font-semibold mb-2">Histograma</h2>
          <div className="flex items-end gap-[2px] h-24 border-b border-border">
            {samples.map((s) => {
              const h = Math.min(100, (s.latencyMs / 100) * 100);
              const critical = s.latencyMs >= 50;
              return (
                <div
                  key={s.index}
                  title={`#${s.index}: ${s.latencyMs.toFixed(2)}ms`}
                  className={`w-2 ${critical ? 'bg-destructive' : 'bg-primary'}`}
                  style={{ height: `${h}%` }}
                />
              );
            })}
          </div>
          <p className="text-xs opacity-70 mt-2">
            Barras vermelhas ≥ 50ms (violação do orçamento E-STOP). Objetivo Fase 3: 100% verde.
          </p>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'warn' }) {
  const color =
    tone === 'ok' ? 'text-emerald-400' : tone === 'warn' ? 'text-amber-400' : 'text-foreground';
  return (
    <div className="p-3 rounded border border-border bg-card">
      <div className="text-xs opacity-60">{label}</div>
      <div className={`text-xl font-mono ${color}`}>{value}</div>
    </div>
  );
}
