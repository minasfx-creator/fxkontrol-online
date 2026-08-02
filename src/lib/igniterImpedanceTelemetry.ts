/**
 * ─── Igniter Impedance Telemetry (preditiva) ────────────────────────
 * Motor PURO (sem React, sem IO) que analisa séries temporais de
 * impedância por pino e emite alertas ANTECIPADOS de curto/abertura,
 * antes que o intertravamento precise recorrer ao E-STOP.
 *
 * Não dispara, não arma, não muta workMode. Somente leitura/análise.
 *
 * Níveis de risco:
 *   NOMINAL   — dentro da faixa de igniter saudável e estável
 *   DRIFT     — variação relevante vs baseline (aquecimento/contato)
 *   PRE_SHORT — tendência descendente rápida rumo ao curto (ALERTA ANTECIPADO)
 *   PRE_OPEN  — tendência ascendente rápida rumo à abertura
 *   SHORT     — curto confirmado (< 0.5 Ω)
 *   OPEN      — circuito aberto (> 200 Ω)
 *   UNKNOWN   — sem leitura confiável
 */

export type ImpedanceRisk =
  | 'UNKNOWN'
  | 'NOMINAL'
  | 'DRIFT'
  | 'PRE_OPEN'
  | 'PRE_SHORT'
  | 'OPEN'
  | 'SHORT';

export interface ImpedanceSample {
  ohms: number;
  at: number; // epoch ms
}

export interface ImpedanceAnalysis {
  pin: number;
  ohms: number;
  baseline: number;
  /** Ω/s — negativo = caminhando para curto */
  slope: number;
  /** Desvio percentual vs baseline (0..1+) */
  drift: number;
  risk: ImpedanceRisk;
  /** Segundos estimados até cruzar o limiar de curto (null se não aplicável) */
  secondsToShort: number | null;
  reason: string;
  samples: number;
  lastAt: number;
}

/** Limiares elétricos (alinhados ao ContinuityCheckService / spec FireOne). */
export const SHORT_OHMS = 0.5;
export const OK_MAX_OHMS = 50;
export const OPEN_OHMS = 200;

/** Sensibilidade preditiva. */
export const DRIFT_WARN = 0.15;          // 15% vs baseline
export const PRE_SHORT_SLOPE = -0.6;     // Ω/s
export const PRE_OPEN_SLOPE = 4;         // Ω/s
export const PREDICT_HORIZON_S = 20;     // janela de antecipação
export const MAX_SAMPLES = 32;           // ring por pino (zero-GC-ish)

function isFinitePositive(v: number): boolean {
  return Number.isFinite(v) && v >= 0;
}

/** Regressão linear simples (Ω/s) sobre a janela. */
export function linearSlope(samples: readonly ImpedanceSample[]): number {
  const pts = samples.filter((s) => isFinitePositive(s.ohms));
  if (pts.length < 3) return 0;
  const t0 = pts[0].at;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const p of pts) {
    const x = (p.at - t0) / 1000;
    sx += x; sy += p.ohms; sxx += x * x; sxy += x * p.ohms;
  }
  const n = pts.length;
  const den = n * sxx - sx * sx;
  if (Math.abs(den) < 1e-9) return 0;
  return (n * sxy - sx * sy) / den;
}

export function analyzeSeries(pin: number, samples: readonly ImpedanceSample[]): ImpedanceAnalysis {
  const last = samples[samples.length - 1];
  const now = last?.at ?? 0;
  const ohms = last?.ohms ?? Number.POSITIVE_INFINITY;

  const base: ImpedanceAnalysis = {
    pin,
    ohms,
    baseline: ohms,
    slope: 0,
    drift: 0,
    risk: 'UNKNOWN',
    secondsToShort: null,
    reason: 'Sem leitura',
    samples: samples.length,
    lastAt: now,
  };

  if (!last || !isFinitePositive(ohms)) return base;

  // Baseline = mediana das primeiras leituras válidas da janela.
  const valid = samples.filter((s) => isFinitePositive(s.ohms)).map((s) => s.ohms);
  const head = valid.slice(0, Math.max(1, Math.min(5, valid.length)));
  const sorted = [...head].sort((a, b) => a - b);
  const baseline = sorted[Math.floor(sorted.length / 2)];
  const drift = baseline > 0 ? Math.abs(ohms - baseline) / baseline : 0;
  const slope = linearSlope(samples);

  const secondsToShort =
    slope < 0 && ohms > SHORT_OHMS ? (ohms - SHORT_OHMS) / -slope : null;

  let risk: ImpedanceRisk;
  let reason: string;

  if (ohms < SHORT_OHMS) {
    risk = 'SHORT';
    reason = `Curto confirmado (${ohms.toFixed(2)} Ω < ${SHORT_OHMS} Ω)`;
  } else if (ohms > OPEN_OHMS) {
    risk = 'OPEN';
    reason = `Circuito aberto (${ohms.toFixed(0)} Ω > ${OPEN_OHMS} Ω)`;
  } else if (
    slope <= PRE_SHORT_SLOPE &&
    secondsToShort !== null &&
    secondsToShort <= PREDICT_HORIZON_S
  ) {
    risk = 'PRE_SHORT';
    reason = `Queda de ${Math.abs(slope).toFixed(2)} Ω/s — curto previsto em ~${secondsToShort.toFixed(0)}s`;
  } else if (slope >= PRE_OPEN_SLOPE && ohms > OK_MAX_OHMS) {
    risk = 'PRE_OPEN';
    reason = `Subida de ${slope.toFixed(1)} Ω/s — contato se perdendo`;
  } else if (drift >= DRIFT_WARN) {
    risk = 'DRIFT';
    reason = `Desvio de ${(drift * 100).toFixed(0)}% vs baseline ${baseline.toFixed(1)} Ω`;
  } else {
    risk = 'NOMINAL';
    reason = `Estável em ${ohms.toFixed(1)} Ω`;
  }

  return { ...base, baseline, slope, drift, risk, secondsToShort, reason };
}

export const RISK_SEVERITY: Record<ImpedanceRisk, number> = {
  UNKNOWN: 0,
  NOMINAL: 1,
  DRIFT: 2,
  PRE_OPEN: 3,
  PRE_SHORT: 4,
  OPEN: 4,
  SHORT: 5,
};

export function worstRisk(list: readonly ImpedanceAnalysis[]): ImpedanceRisk {
  let worst: ImpedanceRisk = 'UNKNOWN';
  for (const a of list) {
    if (RISK_SEVERITY[a.risk] > RISK_SEVERITY[worst]) worst = a.risk;
  }
  return worst;
}

/** Buffer de séries por pino, com ring fixo. */
export class ImpedanceTelemetryBuffer {
  private _series = new Map<number, ImpedanceSample[]>();

  push(pin: number, ohms: number, at = Date.now()): void {
    let arr = this._series.get(pin);
    if (!arr) { arr = []; this._series.set(pin, arr); }
    arr.push({ ohms, at });
    if (arr.length > MAX_SAMPLES) arr.splice(0, arr.length - MAX_SAMPLES);
  }

  series(pin: number): readonly ImpedanceSample[] {
    return this._series.get(pin) ?? [];
  }

  analyzeAll(): ImpedanceAnalysis[] {
    const out: ImpedanceAnalysis[] = [];
    for (const pin of [...this._series.keys()].sort((a, b) => a - b)) {
      out.push(analyzeSeries(pin, this._series.get(pin)!));
    }
    return out;
  }

  clear(): void { this._series.clear(); }
}
