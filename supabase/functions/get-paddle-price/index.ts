import { handleCors, corsHeaders } from '../_shared/cors.ts';
import { gatewayFetch, type PaddleEnv } from '../_shared/paddle.ts';

Deno.serve(async (req) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  try {
    const { priceId, environment } = await req.json();
    if (!priceId || (environment !== 'sandbox' && environment !== 'live')) {
      return new Response(JSON.stringify({ error: 'priceId and environment required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const env = environment as PaddleEnv;
    const response = await gatewayFetch(env, `/prices?external_id=${encodeURIComponent(priceId)}&status=active`);
    if (!response.ok) {
      const details = await response.text();
      console.error('paddle price lookup failed', response.status, details);
      return new Response(JSON.stringify({ error: 'Paddle lookup failed', details }), {
        status: response.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const data = await response.json();
    const active = (data.data ?? []).filter((p: any) => p.status === 'active');
    if (!active.length) {
      return new Response(JSON.stringify({ error: 'Price not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ paddleId: active[0].id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('get-paddle-price error', e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'Unknown' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
