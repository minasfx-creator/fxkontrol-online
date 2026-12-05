import { describe, it, expect, vi } from 'vitest';
import {
  nextShowTime, stepPlayback, readMediaElement, registerAudioClock, getAudioClock,
  HARD_RESYNC_S, SOFT_GAIN, type AudioClockSource,
} from '../audioClock';

const DT = 1 / 60;

describe('nextShowTime', () => {
  it('runs free without a soundtrack', () => {
    expect(nextShowTime(10, DT, 1, null)).toBeCloseTo(10 + DT, 9);
    expect(nextShowTime(10, DT, 2, null)).toBeCloseTo(10 + 2 * DT, 9);
  });

  it('pulls small drift in gently', () => {
    const free = 10 + DT;
    const next = nextShowTime(10, DT, 1, { state: 'playing', time: free + 0.1 });
    expect(next).toBeCloseTo(free + 0.1 * SOFT_GAIN, 9);
  });

  it('snaps on large drift', () => {
    const next = nextShowTime(10, DT, 1, { state: 'playing', time: 10 + HARD_RESYNC_S + 0.5 });
    expect(next).toBe(10 + HARD_RESYNC_S + 0.5);
  });

  it('holds the show while the soundtrack buffers', () => {
    expect(nextShowTime(10, DT, 1, { state: 'buffering', time: 9.98 })).toBe(9.98);
  });

  it('ignores a non-finite audio time', () => {
    expect(nextShowTime(10, DT, 1, { state: 'playing', time: NaN })).toBeCloseTo(10 + DT, 9);
  });

  it('converges on the audio over a long show despite a slow frame clock', () => {
    // The frame clock runs 1% slow; the audio is the truth.
    let show = 0;
    let audio = 0;
    for (let i = 0; i < 60 * 300; i++) {
      audio += DT;
      show = nextShowTime(show, DT * 0.99, 1, { state: 'playing', time: audio });
    }
    expect(Math.abs(show - audio)).toBeLessThan(0.002);
  });
});

describe('stepPlayback', () => {
  const clock = (time: number): AudioClockSource & { seek: ReturnType<typeof vi.fn> } => ({
    read: () => ({ state: 'playing', time }),
    seek: vi.fn(),
  });

  it('sends the audio along when the user seeks while playing', () => {
    const c = clock(10);
    const next = stepPlayback({ current: 42, lastWritten: 10, dt: DT, speed: 1, clock: c });
    expect(c.seek).toHaveBeenCalledWith(42);
    expect(next).toBeCloseTo(42 + DT, 9);
  });

  it('does not treat its own writes as a seek', () => {
    const c = clock(10.02);
    stepPlayback({ current: 10, lastWritten: 10, dt: DT, speed: 1, clock: c });
    expect(c.seek).not.toHaveBeenCalled();
  });

  it('does not seek on the first step after play', () => {
    const c = clock(10);
    stepPlayback({ current: 30, lastWritten: null, dt: DT, speed: 1, clock: c });
    expect(c.seek).not.toHaveBeenCalled();
  });
});

describe('readMediaElement', () => {
  const el = (over: Partial<HTMLMediaElement>) =>
    ({ paused: false, ended: false, error: null, readyState: 4, seeking: false, currentTime: 5, ...over }) as HTMLMediaElement;

  it('reads a playing element', () => {
    expect(readMediaElement(el({}))).toEqual({ state: 'playing', time: 5 });
  });
  it('is absent when paused, ended or failed', () => {
    expect(readMediaElement(el({ paused: true }))).toBeNull();
    expect(readMediaElement(el({ ended: true }))).toBeNull();
    expect(readMediaElement(el({ error: { code: 2 } as MediaError }))).toBeNull();
  });
  it('is buffering while starved or seeking', () => {
    expect(readMediaElement(el({ readyState: 2 }))?.state).toBe('buffering');
    expect(readMediaElement(el({ seeking: true }))?.state).toBe('buffering');
  });
});

describe('registerAudioClock', () => {
  it('only the current source can unregister itself', () => {
    const a: AudioClockSource = { read: () => null, seek: () => {} };
    const b: AudioClockSource = { read: () => null, seek: () => {} };
    const offA = registerAudioClock(a);
    const offB = registerAudioClock(b);
    offA();
    expect(getAudioClock()).toBe(b);
    offB();
    expect(getAudioClock()).toBeNull();
  });
});
