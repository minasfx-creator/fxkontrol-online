// FXK Bridge Pairing edge function.
// action=start (auth required): user gera código one-time (10min).
// action=claim (público + rate-limited): bridge troca código por bridge_token de 180 dias.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, handleCors } from "../_shared/cors.ts";
import { jsonOk, jsonError } from "../_shared/response.ts";

// Alfabeto Crockford-ish sem 0/O/1/I/L
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function randomCode(len = 8): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out.slice(0, 4) + "-" + out.slice(4);
}
function normalizeCode(input: string): string {
  return (input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function randomBridgeToken(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `fxkb_${hex}`;
}
async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    if (action === "start") {
      // Auth normal do usuário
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

      const label = String(body?.label ?? "FXK Bridge").trim().slice(0, 80) || "FXK Bridge";
      // Gera código único (retenta em caso de colisão)
      let code = "";
      for (let i = 0; i < 5; i++) {
        code = randomCode();
        const { data: existing } = await supabaseAdmin
          .from("bridge_pairings")
          .select("id")
          .eq("code", code)
          .maybeSingle();
        if (!existing) break;
      }
      const { error: insErr } = await supabaseAdmin.from("bridge_pairings").insert({
        user_id: userData.user.id,
        code,
        label,
      });
      if (insErr) return jsonError(insErr.message, 500);
      return jsonOk({ code, expires_in: 600 });
    }

    if (action === "claim") {
      const rawCode = String(body?.code ?? "");
      const code = normalizeCode(rawCode);
      if (code.length < 6) return jsonError("invalid code", 400);
      // formatted with dash back
      const formatted = code.length === 8 ? code.slice(0, 4) + "-" + code.slice(4) : code;

      // rate limit: 5 claims / 10min / IP
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "0.0.0.0";
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { count } = await supabaseAdmin
        .from("bridge_pair_attempts")
        .select("*", { count: "exact", head: true })
        .eq("ip", ip)
        .gte("attempted_at", since);
      if ((count ?? 0) >= 5) return jsonError("rate limit exceeded", 429);
      await supabaseAdmin.from("bridge_pair_attempts").insert({ ip });

      const { data: pairing, error: pairErr } = await supabaseAdmin
        .from("bridge_pairings")
        .select("id, user_id, label, expires_at, consumed_at")
        .eq("code", formatted)
        .maybeSingle();
      if (pairErr || !pairing) return jsonError("invalid code", 404);
      if (pairing.consumed_at) return jsonError("code already used", 410);
      if (new Date(pairing.expires_at) < new Date()) return jsonError("code expired", 410);

      const bridgeToken = randomBridgeToken();
      const tokenHash = await sha256Hex(bridgeToken);

      const { data: tokenRow, error: tokErr } = await supabaseAdmin
        .from("bridge_tokens")
        .insert({
          user_id: pairing.user_id,
          token_hash: tokenHash,
          label: `${pairing.label} (${new Date().toISOString().slice(0, 10)})`,
        })
        .select("id")
        .single();
      if (tokErr || !tokenRow) return jsonError(tokErr?.message ?? "token insert failed", 500);

      await supabaseAdmin
        .from("bridge_pairings")
        .update({ consumed_at: new Date().toISOString(), bridge_token_id: tokenRow.id })
        .eq("id", pairing.id);

      return jsonOk({
        bridge_token: bridgeToken,
        user_id: pairing.user_id,
        label: pairing.label,
        expires_in_days: 180,
      });
    }

    return jsonError("unknown action", 400);
  } catch (e) {
    return jsonError((e as Error).message ?? "internal", 500);
  }
});
