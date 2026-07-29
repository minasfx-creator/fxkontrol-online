
# Pagamentos: assinatura + pacotes de créditos IA

## Escopo (respostas do usuário)
- Assinatura Starter (US$19,90/mês) — já existe
- Pacotes de créditos IA avulsos, **mesmos tiers dos planos**
- Upgrade para Pro/Business
- Modal direto no `FXKAssistant` quando faltar crédito → CTA compra
- Expandir `/pricing` (não criar rota nova)

## Tiers (assinatura mensal + pacote avulso equivalente)

| Tier      | Assinatura/mês | Créditos IA/mês | Pacote avulso     |
|-----------|----------------|-----------------|-------------------|
| Starter   | US$19,90       | 500             | US$19,90 = 500cr  |
| Pro       | US$49,90       | 1.500           | US$49,90 = 1.500cr|
| Business  | US$149,90      | 5.000           | US$149,90 = 5.000cr|

Créditos de assinatura renovam mensal. Créditos avulsos **não expiram** e são consumidos depois dos mensais.

## 1. Catálogo Paddle (test env, sync no publish)

Produtos novos via `create_product` / `create_price`:
- `pro_plan` / `pro_monthly` — 4990¢/mês, qty 1-1
- `business_plan` / `business_monthly` — 14990¢/mês, qty 1-1
- `credits_pack` (produto único, 3 preços one-time):
  - `credits_500` — 1990¢
  - `credits_1500` — 4990¢
  - `credits_5000` — 14990¢

## 2. Backend (Lovable Cloud)

**Nova tabela `ai_credit_balances`**
```
user_id uuid PK, environment text,
monthly_included int,        -- da assinatura (reset no ciclo)
monthly_used int,
pack_balance int,            -- créditos avulsos comprados (não expiram)
plan_key text,               -- starter | pro | business | none
period_end timestamptz,
updated_at timestamptz
```
+ GRANTs, RLS SELECT próprio, trigger `updated_at`.

**Tabela `ai_credit_ledger`** (auditoria: purchase / consume / monthly_reset).

**RPC `consume_ai_credit(uid, amount)`**: consome mensal→pack, retorna `{allowed, remaining}`.

**Webhook `payments-webhook`** (extensão):
- `subscription.created/updated`: mapear `price_id` → `plan_key`, gravar `monthly_included` + `period_end`
- `transaction.completed` com `price_id ∈ credits_*`: creditar `pack_balance` via `customData.userId`
- Job/trigger diário: se `period_end < now()` e ativo → reset `monthly_used=0`, avançar `period_end`

**`fxk-ai-chat`** troca gate `has_active_subscription` por `consume_ai_credit(uid,1)`; se `allowed=false` retorna `402 { code:'AI_CREDITS_EXHAUSTED', remaining:0 }`.

## 3. Frontend

**`/pricing` redesenhado** (2 seções):
- **Planos** — 3 cards (Starter/Pro/Business), toggle mensal, badge "seu plano atual", CTA checkout Paddle overlay
- **Pacotes de créditos** — 3 cards, CTA one-time checkout

**`useAiCredits()`** — lê `ai_credit_balances`, expõe `{monthlyRemaining, packBalance, total, plan}` com realtime.

**`FXKAssistant` — modal upgrade**: quando `code==='AI_CREDITS_EXHAUSTED'` abre dialog com 2 tabs (Assinar plano maior / Comprar pacote), CTAs `openCheckout('pro_monthly')` e `openCheckout('credits_1500')`, link "Ver todos" → `/pricing`.

**`/billing`** — adiciona bloco "Créditos IA" (mensal restante / pack) + botão "Comprar mais".

## 4. Sidebar / painel More
Item "Pagamentos" no More já aponta; adicionar sub-links Planos e Créditos que fazem scroll para seções do `/pricing`.

## Notas técnicas
- Créditos IA aqui são **do app** (contador por end-user na tabela), separados dos créditos Lovable do workspace do dev.
- Consumo: 1 crédito por mensagem de chat IA (ajustável depois).
- `useSubscription` continua fonte de verdade pra gates de "assinante ativo"; `useAiCredits` para saldo.
- Todos os `create_product`/`create_price` só no test env; publish sincroniza pra live automaticamente.
- Sem breaking change no schema atual: `subscriptions` continua igual, novos triggers só populam a nova tabela.

Ok pra seguir? Se preferir tiers/preços diferentes, me diga antes que eu já ajusto tudo (Paddle + UI + copy) em uma passada.
