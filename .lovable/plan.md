
# Cobrança mensal — Starter $19,90/mês

Paddle já está habilitado no projeto (chaves sandbox/live + webhook secrets + tabela `subscriptions` + `has_active_subscription` já existem). Vou completar o restante.

## 1. Catálogo Paddle (test env, sincroniza no publish)

- Produto `starter_plan` — "FX Kontrol Starter"
- Preço `starter_monthly` — USD 19,90/mês, quantidade fixa 1
- Trial de 14 dias configurado no preço (Paddle `trial_period`)

## 2. Infra client-side (Paddle.js)

- `src/lib/paddle.ts` — init SDK, resolver de price ID, `getPaddleEnvironment()`
- `src/hooks/usePaddleCheckout.ts` — abre overlay com `customData.userId`
- `src/hooks/useSubscription.ts` — lê `subscriptions` filtrando por `environment`, com realtime
- `src/components/PaymentTestModeBanner.tsx` — banner só em test mode

## 3. Edge functions

- `get-paddle-price` — resolve `starter_monthly` → ID interno do Paddle
- `payments-webhook` — handler já-conhecido do padrão Paddle: cria/atualiza/cancela `subscriptions` via service role, com `?env=sandbox|live`
- `customer-portal` — abre portal Paddle para o usuário gerenciar/cancelar

## 4. Páginas novas

- `/pricing` — card do Starter com preço + 14 dias grátis + CTA checkout
- `/billing` — status da assinatura, dias restantes de trial, botão "Gerenciar assinatura" (portal)
- `/terms`, `/refund`, `/privacy` — páginas legais exigidas pela Paddle (readiness check para go-live). Precisamos do **nome legal da empresa** (razão social ou nome do operador) — vou perguntar antes de gerar.

## 5. Gates de assinatura

Bloqueio duplo (UI + server-side):

- **Criação com IA** — `FXKAssistant`, `SwarmGPTPanel`, `AIShowBuilderPanel`, `fxk-ai-chat` edge function
- **Disparadores reais** — `/offline-fire`, `PyroControllerCard`, `uiCommandGateway.fire()` e handlers de FIRE/ARM em `real_operation`

Design mode e simulation continuam **livres** (respeita a regra core: safety blocks só em real_operation). Gate mostra CTA "Assine para desbloquear" com link para `/pricing`. `fxk-ai-chat` valida `has_active_subscription(uid, env)` server-side e retorna 402 quando faltar.

## 6. UI

- Item "Assinatura" no `AppSidebar` (ícone Crown) apontando para `/billing`
- Banner de trial (dias restantes) no MainLayout quando `status='trialing'`
- Banner test-mode no topo (Paddle sandbox)

## 7. Go-live checklist

Depois de publicado:
1. Publicar app → produto/preço sincronizam para live
2. Abrir Payments dashboard → completar readiness (páginas legais) → verificação Paddle
3. Após aprovação, cobrança real fica ativa automaticamente

## Notas técnicas

- Schema atual de `subscriptions` já bate com padrão Paddle (upsert por `paddle_subscription_id`); vou verificar se falta o índice/unique e migrar se necessário.
- `sync_subscription_features` trigger já mapeia `price_id` → `plan_key` (`starter_monthly` cai em `pro` no ILIKE atual — vou ajustar para reconhecer `starter` explicitamente e alinhar com a entitlement `starter`).
- Nenhum bloqueio novo em `design`/`simulation` (respeita memory `WorkMode: design/simulation = SEM bloqueios`).
- Preço USD 19,90 (`amount: 1990` centavos). Se preferir BRL ou EUR como moeda base, me avise.

**Antes de começar preciso do nome legal** (empresa ou operador individual) para preencher Termos/Refund/Privacidade. Sem isso a Paddle rejeita o readiness check.
