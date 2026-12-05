/**
 * Project audio is kept in the private "audio" storage bucket and played
 * through short-lived signed URLs. A signed URL must never be what a project
 * stores: it stops working after an hour. Projects store a reference to the
 * file ("storage:audio/<path>") and get a fresh signed URL when opened.
 */
const PREFIX = 'storage:audio/';
const SIGNED_RE = /\/storage\/v1\/object\/sign\/audio\/([^?#]+)/;

/** The file's path in the audio bucket, from a stored reference or a signed URL. */
export function audioStoragePath(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith(PREFIX)) return url.slice(PREFIX.length) || null;
  const m = SIGNED_RE.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * What to store for the open audio: a storage reference, a permanent URL as
 * is, or `undefined` for a local blob that cannot be stored (keep what the
 * project already has).
 */
export function audioToStore(url: string | null): string | null | undefined {
  if (!url) return null;
  if (url.startsWith('blob:') || url.startsWith('data:')) return undefined;
  const path = audioStoragePath(url);
  return path ? PREFIX + path : url;
}

/** Signed URLs given to the player last this long. */
export const AUDIO_SIGNED_URL_SECONDS = 6 * 3600;
