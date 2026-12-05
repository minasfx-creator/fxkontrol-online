import { test, expect, inApp } from './fixtures';

const STORE = '/src/store/useProjectStore.ts';
const CLOCK = '/src/lib/playback/audioClock.ts';

/** A mono 16-bit WAV with a click every half second. */
function wav(seconds: number, rate = 22050): Buffer {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const amp = t % 0.5 < 0.05 ? 1 : 0.2;
    buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 220 * t) * 12000 * amp), 44 + i * 2);
  }
  return buf;
}

test('the soundtrack is decoded once and drives the show clock', async ({ editor, context, pageErrors }) => {
  const WAV = wav(40);
  let fetches = 0;
  await context.route(/e2e-track\.wav/, (r) => {
    if (r.request().resourceType() === 'fetch') fetches++;
    const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers()['range'] ?? '');
    if (m) {
      const a = +m[1], z = m[2] ? +m[2] : WAV.length - 1;
      return r.fulfill({ status: 206, contentType: 'audio/wav', body: WAV.subarray(a, z + 1), headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${WAV.length}` } });
    }
    return r.fulfill({ status: 200, contentType: 'audio/wav', body: WAV, headers: { 'accept-ranges': 'bytes' } });
  });
  const store = <T>(body: string) => inApp<T>(editor, STORE, `const s = m.useProjectStore.getState(); ${body}`);
  const clock = () => inApp<{ state: string; time: number } | null>(editor, CLOCK, `const c = m.getAudioClock(); return c ? c.read() : null;`);

  await store(`s.setAudioUrl(location.origin + '/e2e-track.wav');`);
  await expect.poll(() => store<number>('return s.duration;')).toBeGreaterThanOrEqual(40);

  // Zooming the timeline or changing the show length must not fetch/decode again.
  const zoomIn = editor.locator('button:has(svg.lucide-zoom-in)').first();
  for (let i = 0; i < 3; i++) await zoomIn.click();
  await store('s.setDuration(90);');
  await editor.waitForTimeout(800);
  expect(fetches).toBe(1);

  // While playing, the audio is the master clock.
  await store('s.setCurrentTime(2); s.setPlaying(true);');
  await expect.poll(async () => (await clock())?.state).toBe('playing');
  await editor.waitForTimeout(2000);
  const drift = await inApp<number>(editor, CLOCK, `
    const st = (await import('${STORE}')).useProjectStore;
    const t0 = st.getState().currentTime;
    await new Promise((res) => { const un = st.subscribe((x) => { if (x.currentTime !== t0) { un(); res(null); } }); });
    return m.getAudioClock().read().time - st.getState().currentTime;`);
  expect(Math.abs(drift)).toBeLessThan(0.25);

  // A seek while playing takes the audio along.
  await store('s.setCurrentTime(20);');
  await expect.poll(async () => (await clock())?.time ?? 0).toBeGreaterThan(19.9);
  expect((await clock())!.time).toBeLessThan(24);

  await store('s.setPlaying(false);');
  await expect.poll(clock).toBeNull();
  expect(pageErrors).toEqual([]);
});

test('a soundtrack that cannot load is reported once', async ({ editor, context }) => {
  await context.route(/e2e-missing\.mp3/, (r) => r.fulfill({ status: 404, body: 'nope' }));
  await inApp(editor, STORE, `m.useProjectStore.getState().setAudioUrl(location.origin + '/e2e-missing.mp3');`);
  const toast = editor.locator('[data-sonner-toast]').filter({ hasText: /segue sem trilha/ });
  await expect(toast).toHaveCount(1);
});
