/**
 * Timeline snapping — helper canônico compartilhado por drop-to-create (arrastar
 * da biblioteca de efeitos) e por reposicionamento de cues já existentes.
 *
 * Prioridade de snap (o primeiro que casar dentro do threshold vence):
 *   1. Playhead (sincronização com o áudio — o operador quer o cue no ponto ouvido)
 *   2. Bordas de cues vizinhos na mesma track (edge-to-edge, magnético)
 *   3. Grade de beats/compassos (quando BPM + snapToBeat ativos)
 *   4. Início/fim do show
 *
 * Puro / data-in data-out: não toca store, safety, workMode nem hardware.
 */

export type SnapKind =
  | 'none'
  | 'playhead'
  | 'item-end'
  | 'item-start'
  | 'measure'
  | 'beat'
  | 'show-start'
  | 'show-end';

export interface SnapItem {
  id: string;
  startTime: number;
  duration: number;
  trackIndex: number;
}

export interface SnapResult {
  /** Tempo final (segundos), já clampeado em [0, duration]. */
  time: number;
  kind: SnapKind;
  /** Rótulo curto para HUD/guia visual. */
  label: string;
  /** true quando houve deslocamento por snap. */
  snapped: boolean;
}

export interface SnapOptions {
  /** Tempo cru derivado do pixel (segundos). */
  time: number;
  pixelsPerSecond: number;
  /** Duração total do show (segundos). */
  duration: number;
  bpm?: number | null;
  /** Flag snapToBeat do store. */
  snapToBeat?: boolean;
  /** Tempo atual do clock de áudio (segundos). */
  playhead?: number | null;
  /** Cues candidatos a snap magnético. */
  items?: SnapItem[];
  /** Restringe snap magnético a esta track. */
  trackIndex?: number;
  /** Cue sendo movido (excluído dos candidatos). */
  ignoreItemId?: string;
  /** Duração do cue sendo criado/movido (para snap do fim). */
  movingDuration?: number;
  /** Threshold em pixels de tela (default 8). */
  thresholdPx?: number;
}

const DEFAULT_THRESHOLD_PX = 8;

export function formatTimecode(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const cs = Math.floor((s % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function snapTimelineTime(opts: SnapOptions): SnapResult {
  const {
    pixelsPerSecond,
    duration,
    bpm = null,
    snapToBeat = false,
    playhead = null,
    items = [],
    trackIndex,
    ignoreItemId,
    movingDuration = 0,
    thresholdPx = DEFAULT_THRESHOLD_PX,
  } = opts;

  const pps = pixelsPerSecond > 0 ? pixelsPerSecond : 1;
  const raw = clamp(opts.time, 0, Math.max(0, duration));
  const tol = thresholdPx / pps;

  const accept = (candidate: number, kind: SnapKind, label: string): SnapResult | null => {
    if (!Number.isFinite(candidate)) return null;
    const t = clamp(candidate, 0, Math.max(0, duration));
    if (Math.abs(raw - t) > tol) return null;
    return { time: t, kind, label, snapped: true };
  };

  // 1. Playhead (áudio)
  if (playhead != null && Number.isFinite(playhead)) {
    const hit = accept(playhead, 'playhead', `Playhead ${formatTimecode(playhead)}`);
    if (hit) return hit;
  }

  // 2. Bordas de cues vizinhos (mesma track)
  let best: SnapResult | null = null;
  let bestDelta = Infinity;
  for (const other of items) {
    if (other.id === ignoreItemId) continue;
    if (trackIndex != null && other.trackIndex !== trackIndex) continue;
    const otherEnd = other.startTime + (other.duration || 0);

    // meu início encosta no fim do vizinho
    const dStart = Math.abs(raw - otherEnd);
    if (dStart <= tol && dStart < bestDelta) {
      bestDelta = dStart;
      best = { time: clamp(otherEnd, 0, duration), kind: 'item-end', label: `Fim do cue ${formatTimecode(otherEnd)}`, snapped: true };
    }
    // meu fim encosta no início do vizinho
    if (movingDuration > 0) {
      const candidate = other.startTime - movingDuration;
      const dEnd = Math.abs(raw - candidate);
      if (candidate >= 0 && dEnd <= tol && dEnd < bestDelta) {
        bestDelta = dEnd;
        best = { time: candidate, kind: 'item-start', label: `Início do cue ${formatTimecode(other.startTime)}`, snapped: true };
      }
    }
    // alinhamento de início com início (cues simultâneos)
    const dAlign = Math.abs(raw - other.startTime);
    if (dAlign <= tol && dAlign < bestDelta) {
      bestDelta = dAlign;
      best = { time: clamp(other.startTime, 0, duration), kind: 'item-start', label: `Alinhado ${formatTimecode(other.startTime)}`, snapped: true };
    }
  }
  if (best) return best;

  // 3. Grade musical
  if (snapToBeat && bpm && bpm > 0) {
    const beat = 60 / bpm;
    const measure = beat * 4;
    const nearestMeasure = Math.round(raw / measure) * measure;
    const hitMeasure = accept(nearestMeasure, 'measure', `Compasso ${formatTimecode(nearestMeasure)}`);
    if (hitMeasure) return hitMeasure;
    const nearestBeat = Math.round(raw / beat) * beat;
    const hitBeat = accept(nearestBeat, 'beat', `Beat ${formatTimecode(nearestBeat)}`);
    if (hitBeat) return hitBeat;
  }

  // 4. Extremos do show
  const hitZero = accept(0, 'show-start', 'Início do show');
  if (hitZero) return hitZero;
  if (movingDuration > 0) {
    const endAligned = duration - movingDuration;
    const hitEnd = accept(endAligned, 'show-end', 'Fim do show');
    if (hitEnd) return hitEnd;
  }

  return { time: raw, kind: 'none', label: formatTimecode(raw), snapped: false };
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(Math.max(v, min), max);
}
