/**
 * Soundtrack helpers kept out of the component so they can be tested:
 * the waveform peaks, and how audio failures reach the user.
 */
import { toast } from 'sonner';

/** Mean absolute amplitude per bar, two bars per timeline pixel. */
export function waveformPeaks(
  buffer: Pick<AudioBuffer, 'duration' | 'getChannelData'>,
  pixelsPerSecond: number,
): Float32Array {
  const raw = buffer.getChannelData(0);
  const wanted = Math.round(buffer.duration * pixelsPerSecond * 2);
  const bars = Math.max(1, Math.min(raw.length, Number.isFinite(wanted) ? wanted : 1));
  const block = Math.max(1, Math.floor(raw.length / bars));
  const peaks = new Float32Array(bars);
  for (let i = 0; i < bars; i++) {
    const start = i * block;
    const stop = Math.min(raw.length, start + block);
    let sum = 0;
    for (let j = start; j < stop; j++) sum += Math.abs(raw[j]);
    peaks[i] = stop > start ? sum / (stop - start) : 0;
  }
  return peaks;
}

const TOAST_ID = 'fxk-audio-failure';

/** What the user is told when the soundtrack cannot load or play; null = say nothing. */
export function describeAudioFailure(kind: 'load' | 'play', err: unknown): string | null {
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  // play() interrupted by a pause or a new source: expected, not a failure.
  if (name === 'AbortError') return null;
  if (name === 'NotAllowedError') {
    return 'O navegador bloqueou o som. Toque em reproduzir de novo para ouvir a trilha.';
  }
  const code = err && typeof err === 'object' && 'code' in err ? Number((err as { code: unknown }).code) : 0;
  // MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED = 4, MEDIA_ERR_DECODE = 3
  if (name === 'NotSupportedError' || code === 4 || code === 3) {
    return 'Formato de áudio não suportado ou arquivo danificado. O show segue sem trilha.';
  }
  // MEDIA_ERR_NETWORK = 2
  if (code === 2) return 'A conexão caiu ao carregar o áudio. O show segue sem trilha.';
  return kind === 'load'
    ? 'Não foi possível carregar o áudio do show. O show segue sem trilha.'
    : 'Não foi possível tocar o áudio do show. O show segue sem trilha.';
}

export function reportAudioFailure(kind: 'load' | 'play', err: unknown): void {
  const message = describeAudioFailure(kind, err);
  if (!message) return;
  console.error(`[audio] ${kind} failed:`, err);
  // One toast at a time: repeated failures update it instead of stacking.
  toast.error(message, { id: TOAST_ID });
}
