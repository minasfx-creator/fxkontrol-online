import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors, corsHeaders } from "../_shared/cors.ts";
import { requireAuth } from "../_shared/auth.ts";
import { SYSTEM_PROMPT } from "./systemPrompt.ts";

serve(async (req) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  const auth = await requireAuth(req);
  if (auth.error) return auth.error;

  try {
    // Subscription gate — AI creation is a paid feature.
    // Derives environment from the caller's client token (test / live) via body.
    const requestJson = await req.json();
    const { messages, environment } = requestJson;
    const env = environment === 'live' ? 'live' : 'sandbox';

    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      serviceKey ?? Deno.env.get("SUPABASE_ANON_KEY")!,
      serviceKey ? {} : { global: { headers: { Authorization: req.headers.get("Authorization")! } } },
    );

    let allowed = false;
    console.log('gate check', { userId: auth.userId, env, hasServiceKey: !!serviceKey });

    const { data: rpcAllowed, error: rpcError } = await service.rpc('has_active_subscription', {
      user_uuid: auth.userId,
      check_env: env,
    });
    if (rpcError) {
      console.error('has_active_subscription rpc failed', rpcError, 'serviceKey?', !!serviceKey);
      // Fallback: read the subscription row directly with the caller's own client (RLS-scoped).
      const { data: sub, error: subError } = await auth.client
        .from('subscriptions')
        .select('status, current_period_end')
        .eq('user_id', auth.userId)
        .eq('environment', env)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (subError) console.error('subscription fallback failed', subError);
      const s = sub as { status?: string; current_period_end?: string | null } | null;
      allowed = !!s
        && ['active', 'trialing', 'past_due'].includes(s.status ?? '')
        && (!s.current_period_end || new Date(s.current_period_end) > new Date());
    } else {
      allowed = !!rpcAllowed;
    }

    if (!allowed) {
      return new Response(JSON.stringify({
        error: 'Assinatura necessária para usar a IA. Ative seu teste grátis em /pricing.',
        code: 'SUBSCRIPTION_REQUIRED',
      }), {
        status: 402,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    // Consume 1 AI credit (monthly first, then pack). 402 with balance details when empty.
    const { data: creditResult, error: creditError } = await service.rpc('consume_ai_credit', {
      uid: auth.userId,
      env,
      amount: 1,
    });
    if (creditError) {
      console.error('consume_ai_credit failed', creditError);
      return new Response(JSON.stringify({ error: 'Falha ao validar créditos IA', code: 'CREDIT_CHECK_FAILED', detail: creditError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!(creditResult as any)?.allowed) {
      return new Response(JSON.stringify({
        error: 'Créditos IA esgotados. Compre um pacote ou faça upgrade em /pricing.',
        code: 'AI_CREDITS_EXHAUSTED',
        balance: creditResult,
      }), {
        status: 402,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const hasImages = messages.some((m: any) =>
      Array.isArray(m.content) && m.content.some((c: any) => c.type === 'image_url')
    );
    const model = hasImages ? "google/gemini-2.5-pro" : "google/gemini-2.5-flash";

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Aguarde alguns segundos." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos AI esgotados. Adicione fundos em Settings > Workspace > Usage.", code: 'AI_CREDITS_EXHAUSTED' }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("fxk-ai-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
