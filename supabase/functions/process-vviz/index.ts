// process-vviz — Background ingestion of large VVIZ uploads.
// Returns 202 immediately and continues parsing/normalization via EdgeRuntime.waitUntil.
//
// Contract (request body, application/json):
//   { storagePath: string, bucket?: string, jobId?: string, userId?: string }
//
// Side effects: writes a progress/result row to `vviz_jobs` if that table exists.
// If the table is missing the job still runs and logs to stdout (safe no-op).

import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

// EdgeRuntime is provided by Supabase Deno deploy runtime
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

interface VvizJobRequest {
  storagePath: string;
  bucket?: string;
  jobId?: string;
  userId?: string;
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

function admin() {
  return createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function safeUpsertJob(row: Record<string, unknown>) {
  try {
    const sb = admin();
    await sb.from('vviz_jobs').upsert(row, { onConflict: 'id' });
  } catch (e) {
    console.warn('[process-vviz] vviz_jobs upsert skipped:', (e as Error).message);
  }
}

async function processInBackground(req: VvizJobRequest, jobId: string) {
  const startedAt = Date.now();
  await safeUpsertJob({ id: jobId, status: 'running', started_at: new Date().toISOString() });

  try {
    const sb = admin();
    const bucket = req.bucket ?? 'assets';

    const { data: file, error: dlErr } = await sb.storage.from(bucket).download(req.storagePath);
    if (dlErr || !file) throw new Error(`download failed: ${dlErr?.message ?? 'no file'}`);

    const sizeBytes = file.size;
    const text = await file.text();

    // Lightweight structural validation — full normalization happens in client worker today.
    let droneCount = 0;
    let durationMs = 0;
    try {
      const json = JSON.parse(text);
      const fleet = json?.drones ?? json?.fleet ?? [];
      droneCount = Array.isArray(fleet) ? fleet.length : 0;
      durationMs = Number(json?.durationMs ?? json?.duration ?? 0) || 0;
    } catch {
      // Streaming VVIZ files are not always strict JSON; record size only.
    }

    const elapsedMs = Date.now() - startedAt;
    await safeUpsertJob({
      id: jobId,
      status: 'done',
      finished_at: new Date().toISOString(),
      size_bytes: sizeBytes,
      drone_count: droneCount,
      duration_ms: durationMs,
      elapsed_ms: elapsedMs,
    });
    console.info(`[process-vviz] ${jobId} done in ${elapsedMs}ms (${droneCount} drones)`);
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    console.error(`[process-vviz] ${jobId} failed:`, message);
    await safeUpsertJob({
      id: jobId,
      status: 'error',
      finished_at: new Date().toISOString(),
      error: message,
    });
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method-not-allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Require auth — this function uses service-role storage; reject anon callers.
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const authClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const callerId = userData.user.id;

  let body: VvizJobRequest;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'invalid-json' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (!body?.storagePath || typeof body.storagePath !== 'string') {
    return new Response(JSON.stringify({ error: 'storagePath required' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Enforce per-user path scoping — the first path segment must equal the caller's uid.
  // Matches the storage RLS convention used elsewhere (e.g. go-live-evidence).
  const firstSegment = body.storagePath.split('/')[0];
  if (firstSegment !== callerId) {
    return new Response(JSON.stringify({ error: 'forbidden: storagePath must be under your user folder' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const jobId = body.jobId ?? crypto.randomUUID();

  // Fire-and-forget: respond 202 immediately, keep processing alive past response.
  EdgeRuntime.waitUntil(processInBackground(body, jobId));

  return new Response(JSON.stringify({ jobId, status: 'accepted' }), {
    status: 202,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});

