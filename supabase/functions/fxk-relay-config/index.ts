// FXK Relay Config — retorna lista de plugs Tuya do usuário pra hydrate do bridge.
// Aceita tanto bridge_token (fxkb_...) quanto JWT de usuário (legado, 30 dias).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors } from "../_shared/cors.ts";
import { jsonOk, jsonError } from "../_shared/response.ts";

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) {
    return jsonError("unauthorized: missing Bearer token", 401);
  }
  const token = auth.slice(7).trim();

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let userId: string | null = null;
  let authMode: "bridge_token" | "user_jwt" = "user_jwt";

  if (token.startsWith("fxkb_")) {
    authMode = "bridge_token";
    const hash = await sha256Hex(token);
    const { data, error } = await admin
      .from("bridge_tokens")
      .select("user_id, revoked_at, expires_at")
      .eq("token_hash", hash)
      .maybeSingle();
    if (error || !data) return jsonError("invalid bridge token", 401);
    if (data.revoked_at) return jsonError("bridge token revoked", 401);
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      return jsonError("bridge token expired", 401);
    }
    userId = data.user_id;
    // update usage async (não bloqueia)
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
    admin
      .from("bridge_tokens")
      .update({ last_used_at: new Date().toISOString(), last_used_ip: ip })
      .eq("token_hash", hash)
      .then(() => {});
  } else {
    // Legado: JWT do usuário
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } },
    );
    const { data: userData, error: userErr } = await supabaseUser.auth.getUser(token);
    if (userErr || !userData?.user) return jsonError("invalid user token", 401);
    userId = userData.user.id;
  }

  if (!userId) return jsonError("unauthorized", 401);

  const { data: plugs, error: plugErr } = await admin
    .from("fxk_relay_devices")
    .select("device_id, ip_address, local_key, protocol_version, label, safety_class")
    .eq("user_id", userId);
  if (plugErr) return jsonError(plugErr.message, 500);

  return jsonOk({
    ok: true,
    auth_mode: authMode,
    plugs: (plugs ?? []).map((p) => ({
      device_id: p.device_id,
      ip: p.ip_address,
      local_key: p.local_key,
      version: parseFloat(p.protocol_version ?? "3.3"),
      label: p.label,
      safety_class: p.safety_class,
    })),
    server_time: new Date().toISOString(),
  });
});
