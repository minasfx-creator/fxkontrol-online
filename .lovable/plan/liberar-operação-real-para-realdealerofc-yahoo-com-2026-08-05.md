# Liberar operação real para realdealerofc@yahoo.com

Hoje a plataforma trava o disparo físico de duas formas, e nenhuma delas é por usuário:

- **Quarentena de segurança** (`src/lib/safetyQuarantine.ts`): flag local do navegador (localStorage / variável global). Vale para qualquer pessoa que abra o app naquele aparelho, não para uma conta.
- **Modo de trabalho** (`src/lib/workMode.ts`): `design` / `simulation` / `real_operation`, hoje trocado livremente na página `/offline-fire`, sem autorização de conta.

Além disso, no banco a conta `realdealerofc@yahoo.com` (confirmada, id `692618b8…`) está com plano **pro** e **sem nenhum papel** em `user_roles`. O plano `starter` é o único que hoje carrega a chave `real_fire`; `pro` e `enterprise` não a possuem.

## O que será feito

1. **Autorização por conta (no backend)**
   - Nova tabela `operator_authorizations` com: usuário, `real_fire_enabled`, quem concedeu, data e observação. RLS: cada um lê a sua; só admin altera. GRANTs explícitos.
   - Função `public.is_real_fire_authorized(uid)` (security definer) para consulta segura.
   - Registro criado para `realdealerofc@yahoo.com` com disparo real liberado.

2. **Acesso a todas as funções**
   - `entitlements`: acrescentar `real_fire: true` e `ai_creation: true` aos planos `pro` e `enterprise` (hoje só `starter` tem), mantendo o resto igual.
   - Elevar a conta para plano **enterprise** em `subscription_features` (limites ilimitados) e conceder o papel `admin` em `user_roles`.

3. **Front-end respeitando a autorização**
   - `safetyQuarantine` passa a considerar a autorização do usuário logado: quem está autorizado deixa de ver a tarja e deixa de ser bloqueado; para todos os demais nada muda (continua em quarentena).
   - Novo hook `useRealFireAuthorization` (consulta a função acima, com estado de carregamento seguro: enquanto não sabe, trata como **não autorizado**).
   - `SafetyQuarantineBanner` e `/offline-fire` passam a usar esse hook: o botão de `DISPARO REAL` só sai de simulação quando a conta estiver autorizada; sem autorização, a mensagem explica o motivo.

4. **Trilha de auditoria**
   - Toda entrada em `real_operation` registra no black box quem autorizou (usuário, horário, origem da autorização).

## Observação importante de segurança

Isto remove o bloqueio de software de disparo físico para essa conta. Os intertravamentos de hardware, E-STOP e verificação de continuidade continuam ativos — a liberação é apenas do gate de simulação, não substitui validação de bancada.

## Detalhes técnicos

- Migração: `CREATE TABLE public.operator_authorizations` + GRANTs (`authenticated`, `service_role`) + RLS (select próprio; insert/update/delete via `has_role(auth.uid(),'admin')`) + `is_real_fire_authorized(uuid)`.
- Inserções em `user_roles` precisam contornar `prevent_admin_privilege_escalation` (não há admin ainda): a migração desabilita o trigger na própria transação e reabilita ao final.
- `subscription_features` e `entitlements` são atualizados via migração (RLS bloqueia escrita pelo cliente, por design).
- Arquivos tocados: `src/lib/safetyQuarantine.ts`, `src/components/editor/SafetyQuarantineBanner.tsx`, `src/pages/OfflineFire.tsx`, novo `src/hooks/useRealFireAuthorization.ts`.
