/**
 * The show's soundtrack as the playback master clock.
 *
 * The lockstep playback step used to advance the show by `dt * speed` on its
 * own, so the 3D show and the <audio> element drifted apart over a long show
 * and after any hitch. While the soundtrack is actually playing, the show now
 * follows the audio element: small drift is pulled in gently, large drift
 * snaps, a buffering soundtrack holds the show, and a seek made by the user
 * while playing moves the audio too. With no audio playing (none loaded,
 * play() refused, track ended) the show runs on its own clock as before.
 */

export type AudioClockReading =
  /** Sound is coming out; `time` is the media position in seconds. */
  | { state: 'playing'; time: number }
  /** The element wants to play but is waiting for data: the show waits too. */
  | { state: 'buffering'; time: number };

export interface AudioClockSource {
  /** Null when the soundtrack is paused, ended, failed or absent. */
  read(): AudioClockReading | null;
  seek(time: number): void;
}

let source: AudioClockSource | null = null;

/** The audio track registers itself; the returned function unregisters it. */
export function registerAudioClock(next: AudioClockSource): () => void {
  source = next;
  return () => {
    if (source === next) source = null;
  };
}

export function getAudioClock(): AudioClockSource | null {
  return source;
}

/** Drift beyond this snaps the show straight to the audio position. */
export const HARD_RESYNC_S = 0.25;
/** Share of the remaining drift pulled in per playback step (60 Hz). */
export const SOFT_GAIN = 0.1;
/** A jump in show time larger than this, made outside the clock, is a seek. */
export const SEEK_JUMP_S = 0.05;

/** Reads an HTMLMediaElement the way the playback clock needs it. */
export function readMediaElement(el: HTMLMediaElement): AudioClockReading | null {
  if (el.paused || el.ended || el.error) return null;
  // HAVE_FUTURE_DATA: enough to keep playing right now.
  if (el.readyState < 3 || el.seeking) return { state: 'buffering', time: el.currentTime };
  return { state: 'playing', time: el.currentTime };
}

/** The show time after one playback step. */
export function nextShowTime(
  current: number,
  dt: number,
  speed: number,
  audio: AudioClockReading | null,
): number {
  const free = current + dt * speed;
  if (!audio || !Number.isFinite(audio.time)) return free;
  if (audio.state === 'buffering') return audio.time;
  const drift = audio.time - free;
  if (Math.abs(drift) > HARD_RESYNC_S) return audio.time;
  return free + drift * SOFT_GAIN;
}

/**
 * One playback step that also notices seeks: when the show time is no longer
 * what the previous step wrote and moved by more than SEEK_JUMP_S, somebody
 * else moved it (timeline click, Home, a cue jump), so the audio is sent there
 * and the show continues from the new time instead of being pulled back.
 */
export function stepPlayback(args: {
  current: number;
  lastWritten: number | null;
  dt: number;
  speed: number;
  clock: AudioClockSource | null;
}): number {
  const { current, lastWritten, dt, speed, clock } = args;
  if (clock && lastWritten !== null && Math.abs(current - lastWritten) > SEEK_JUMP_S) {
    clock.seek(current);
    return current + dt * speed;
  }
  return nextShowTime(current, dt, speed, clock ? clock.read() : null);
}
