import { createClient } from 'npm:@supabase/supabase-js@2';
import { verifyWebhook, EventName, type PaddleEnv } from '../_shared/paddle.ts';

let _supabase: ReturnType<typeof createClient> | null = null;
function getSupabase() {
  if (!_supabase) {
    _supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
  }
  return _supabase;
}

// Plan tier mapping — human-readable price IDs to (plan_key, monthly_included).
const PLAN_TIERS: Record<string, { planKey: string; monthly: number }> = {
  starter_monthly: { planKey: 'starter', monthly: 500 },
  pro_monthly: { planKey: 'pro', monthly: 1500 },
  business_monthly: { planKey: 'business', monthly: 5000 },
  starter_annual: { planKey: 'starter', monthly: 500 },
  pro_annual: { planKey: 'pro', monthly: 1500 },
  business_annual: { planKey: 'business', monthly: 5000 },
};


// One-time credit pack IDs → credit amount.
const CREDIT_PACKS: Record<string, number> = {
  credits_500: 500,
  credits_1500: 1500,
  credits_5000: 5000,
};

async function handleSubscriptionCreated(data: any, env: PaddleEnv) {
  const { id, customerId, items, status, currentBillingPeriod, customData } = data;
  const userId = customData?.userId;
  if (!userId) { console.error('No userId in customData'); return; }
  const item = items[0];
  const priceId = item.price.importMeta?.externalId;
  const productId = item.product.importMeta?.externalId;
  if (!priceId || !productId) {
    console.warn('missing importMeta.externalId', { rawPriceId: item.price.id, rawProductId: item.product.id });
    return;
  }
  const sb = getSupabase();
  await sb.from('subscriptions').upsert({
    user_id: userId,
    paddle_subscription_id: id,
    paddle_customer_id: customerId,
    product_id: productId,
    price_id: priceId,
    status,
    current_period_start: currentBillingPeriod?.startsAt,
    current_period_end: currentBillingPeriod?.endsAt,
    environment: env,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'paddle_subscription_id' });

  const tier = PLAN_TIERS[priceId];
  if (tier) {
    await sb.rpc('grant_plan_credits', {
      uid: userId,
      env,
      p_plan_key: tier.planKey,
      p_monthly_included: tier.monthly,
      p_period_end: currentBillingPeriod?.endsAt ?? null,
    });
  }
}

async function handleSubscriptionUpdated(data: any, env: PaddleEnv) {
  const { id, status, currentBillingPeriod, scheduledChange, items, customData } = data;
  const sb = getSupabase();
  await sb.from('subscriptions')
    .update({
      status,
      current_period_start: currentBillingPeriod?.startsAt,
      current_period_end: currentBillingPeriod?.endsAt,
      cancel_at_period_end: scheduledChange?.action === 'cancel',
      updated_at: new Date().toISOString(),
    })
    .eq('paddle_subscription_id', id)
    .eq('environment', env);

  // Refresh monthly allowance on renewal / plan change (only for active/trialing).
  const userId = customData?.userId;
  const priceId = items?.[0]?.price?.importMeta?.externalId;
  const tier = priceId ? PLAN_TIERS[priceId] : null;
  if (userId && tier && (status === 'active' || status === 'trialing')) {
    await sb.rpc('grant_plan_credits', {
      uid: userId,
      env,
      p_plan_key: tier.planKey,
      p_monthly_included: tier.monthly,
      p_period_end: currentBillingPeriod?.endsAt ?? null,
    });
  }
}

async function handleSubscriptionCanceled(data: any, env: PaddleEnv) {
  await getSupabase().from('subscriptions')
    .update({ status: 'canceled', updated_at: new Date().toISOString() })
    .eq('paddle_subscription_id', data.id)
    .eq('environment', env);
}

async function handleTransactionCompleted(data: any, env: PaddleEnv) {
  const userId = data.customData?.userId;
  if (!userId) return;
  const sb = getSupabase();
  for (const item of data.items ?? []) {
    const priceId = item.price?.importMeta?.externalId;
    if (!priceId) continue;
    const pack = CREDIT_PACKS[priceId];
    if (!pack) continue;
    const qty = Math.max(1, Number(item.quantity ?? 1));
    await sb.rpc('credit_ai_pack', {
      uid: userId,
      env,
      p_amount: pack * qty,
      p_source_ref: `${priceId}:${data.id}`,
    });
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const url = new URL(req.url);
  const env = (url.searchParams.get('env') || 'sandbox') as PaddleEnv;
  try {
    const event = await verifyWebhook(req, env);
    switch (event.eventType) {
      case EventName.SubscriptionCreated:
        await handleSubscriptionCreated(event.data, env);
        break;
      case EventName.SubscriptionUpdated:
        await handleSubscriptionUpdated(event.data, env);
        break;
      case EventName.SubscriptionCanceled:
        await handleSubscriptionCanceled(event.data, env);
        break;
      case EventName.TransactionCompleted:
        await handleTransactionCompleted(event.data, env);
        break;
      default:
        console.log('Unhandled event:', event.eventType);
    }
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('Webhook error:', e);
    return new Response('Webhook error', { status: 400 });
  }
});
