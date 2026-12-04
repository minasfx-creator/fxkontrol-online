// FXK Bridge Token Management (auth required).
// GET  → lista tokens do usuário (nunca o valor em claro).
// POST { action: "revoke", token_id } → seta revoked_at = now().
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors } from "../_shared/cors.ts";
import { jsonOk, jsonError } from "../_shared/response.ts";

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return jsonError("unauthorized", 401);
  const token = auth.slice(7);

  const supabaseUser = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } },
  );
  const { data: userData, error: userErr } = await supabaseUser.auth.getUser(token);
  if (userErr || !userData?.user) return jsonError("unauthorized", 401);
  const userId = userData.user.id;

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  if (req.method === "GET") {
    const { data, error } = await admin
      .from("bridge_tokens")
      .select("id, label, created_at, last_used_at, last_used_ip, expires_at, revoked_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) return jsonError(error.message, 500);
    return jsonOk({ tokens: data ?? [] });
  }

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const tokenId = String(body?.token_id ?? "");
    if (!tokenId) return jsonError("token_id required", 400);

    if (action === "revoke") {
      const { error } = await admin
        .from("bridge_tokens")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", tokenId)
        .eq("user_id", userId);
      if (error) return jsonError(error.message, 500);
      return jsonOk({ ok: true });
    }
    return jsonError("unknown action", 400);
  }

  return jsonError("method not allowed", 405);
});
