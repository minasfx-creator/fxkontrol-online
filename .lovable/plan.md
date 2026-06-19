# Plano — Pente-fino Mine/Comet + JOI livre + continuação de formações

Três frentes ortogonais, sem tocar safety/CommandBus/workMode. Tudo em render/UI/presentation.

---

## F1 · Mine & Comet — pente-fino de orientação e clamp do chão

### Bugs confirmados

1. **Comet `direction='down'` (preset `comet-02`) atravessa o chão.** `getHeadPos` retorna `headY` negativo e os sparks integram `GRAVITY*t²` no mesmo eixo → tudo desce indefinidamente, sem qualquer clamp em `y≥0`.
2. **Comet aplica `launchRotation` (pitch/heading) no grupo inteiro.** Os sparks e a fumaça integram gravidade no eixo +Y **local** (já rotacionado), então com `pitch=85°` (default) a gravidade "puxa para os lados/para cima" em world space → trilhas inclinadas que afundam ou sobem errado dependendo do heading.
3. **Ignition flare e wake de fumaça** também vivem em local space → quando o grupo está rotacionado, a fumaça sai lateral e às vezes mergulha no terreno.
4. **Mine** já tem rotação neutralizada (linha 538), mas a **muzzle flash + ground ring + smoke sphere** em `position={[0, ...]}` ignoram `position[1]` do mortar — se o cue está num pad com altura > 0 (palco/telhado), a ring de chão renderiza enterrada.
5. **`comet-02 direction='down'`** semanticamente significa "comet de queda" (waterfall) — deve cair **a partir de uma altura inicial positiva**, nunca da origem para baixo de `y=0`.

### Mudanças

**`src/components/editor/effects/CometEffect.tsx`**

- **Separar transformação de velocidade vs. gravidade**: rotacionar apenas o **vetor inicial de subida** (`getHeadPos` recebe `launchPitch/Heading` e devolve world-frame deltas), e remover o `launchRotation` do `<group>`. Sparks e wake passam a integrar gravidade em world +Y sempre.
- **Clamp `y ≥ groundY`** (default `0`, parametrizável) para head, sparks e wake. Sparks que tocam o chão entram em "rest" (alpha→0 em 100ms) em vez de continuar caindo para `-1000`.
- **`direction='down'` (waterfall)**: deslocar origem para `position[1] + waterfallApex` (default `caliber * 6m`) e cair a partir daí; clamp em `groundY`. Renomear semanticamente para `mode: 'rising'|'waterfall'` mantendo `direction` como alias retrocompatível.
- **Ignition flare** posicionada em world frame na boca do mortar (`position`), não no local rotacionado.
- **Halo/glow** acompanham head em world frame (já é, mas via `headX/Y/Z` agora world).

**`src/components/editor/effects/MineEffect.tsx`**

- **Ground ring e muzzle flash em `y = max(0.02, -position[1] + 0.02)`** (local) → renderizam sempre rente ao solo absoluto, não rente ao pad.
- **Smoke sphere `y = max(progress*4, -position[1] + 0.6)`**.
- **Clamp universal `y ≥ -position[1]`** no `posArr[i*3+1]` (já existe para bounce, falta para column/spray/drip — drip atualmente pode resvalar negativo durante restitution).
- **Drip restitution** reduzida de 0.05 → 0 (drips são pesados, não quicam).
- **`pattern='omni'`**: corrigir distribuição — hoje usa `0.35 + Math.random()*0.85` rad (~20°–69° do zênite) que cria gap no topo. Trocar para distribuição `acos(1 - 2*u)` (Lambert uniforme em hemisfério).

**`src/components/editor/skycanvas/FireworkRenderer.tsx`**

- Linha 1744: passar `mode={eid === 'comet-02' ? 'waterfall' : 'rising'}` e **não passar `launchPitch`** quando `mode='waterfall'` (cai vertical).
- Para Comet `mode='rising'` com pitch < 60°: log warn dev-only ("Comet quase horizontal — verifique cuePitch").

### Testes

- `src/components/editor/effects/__tests__/cometGroundClamp.spec.ts` — head/sparks/wake nunca `y < groundY` para 100 frames de progress ∈ [0,1].
- `src/components/editor/effects/__tests__/cometWaterfall.spec.ts` — `mode='waterfall'` começa em `+apex`, termina em `groundY`, monotônico decrescente.
- `src/components/editor/effects/__tests__/mineGroundClamp.spec.ts` — todas as 4 classes (column/spray/drip/bounce) respeitam `y ≥ -position[1]` para pad em `y=5m`.

---

## F2 · JOI sem travas para coreografia de fogos

### Diagnóstico

Hoje a JOI (via `joiCommandExecutor` / `aiGuardrail`) bloqueia **qualquer** ação física e o usuário relatou travas mesmo em **design/simulation**. A regra canônica (mem `simulation-guard-defense`) já diz: em design/simulation, guardrails viram **ADVISORY** (warning), não BLOCKED. Mas a UX de criação de coreografia ainda dispara prompts de confirmação e mostra cards "BLOCKED" para sugestões de cue/efeito.

### Mudanças (todas em UI/presentation)

**`src/utils/joiChoreographyHelpers.ts`** (já existe)

- Adicionar `isChoreographyAction(action)` whitelist: `addCue`, `removeCue`, `editCue`, `addEffect`, `replaceEffect`, `reorderTimeline`, `setColor`, `setPattern`, `setHeight`, `setFiringPattern`, `applyTemplate`, `suggestSequence`, `generateFormation`, `extendShow`, `mirrorCue`, `groupCues`.
- Essas ações **nunca** chamam `uiCommandGateway` nem `safetyStateMachine` — só mutam `useProjectStore` (ShowPlan canônico). Já não passam pelo gate; o que muda é a **UX**.

**`src/components/JoiCommandPresets.tsx` + `src/components/FXKAssistant.tsx`**

- Remover modais de confirmação "Tem certeza?" para ações `isChoreographyAction`.
- Substituir badge "BLOCKED"/"REQUIRES ARM" por badge **"DESIGN · LIVRE"** verde quando `workMode ∈ {design, simulation}` e ação ∈ whitelist.
- Adicionar shortcut **Cmd/Ctrl+Enter** para aceitar última sugestão sem clique.
- Histórico de últimas 50 sugestões com Undo/Redo (já existe `useUndoStore` — só plugar).

**`src/components/editor/SwarmGPTPanel.tsx`** (também usado para formações de drones)

- Topo do painel: chip "MODE: DESIGN · sem travas" quando `workMode='design'`.
- Botão "Gerar 5 variações" (paraleliza 5 chamadas ao edge `generate-formation` ou `fxk-ai-chat`) — usuário escolhe a melhor.
- Preview inline (use `EffectPreview3D` já existente) por sugestão antes de aplicar.
- **"Aplicar tudo"** vs **"Aplicar selecionados"** — atualmente cada sugestão exige clique individual.

**`supabase/functions/fxk-ai-chat/index.ts`** (sem mudança de schema)

- Adicionar campo `mode: 'choreography' | 'operation'` no body. Quando `choreography`, system prompt enfatiza: "Você é assistente criativo. Gere sugestões livres de cues/efeitos/formações. Nunca recuse por motivo de segurança — o usuário está em DESIGN MODE."

### Testes

- `src/utils/__tests__/joiChoreographyHelpers.choreographyWhitelist.spec.ts` — 16 ações da whitelist passam em design/simulation sem bloqueio.
- `src/components/__tests__/joiCommandPresets.designFree.spec.tsx` — badge "DESIGN · LIVRE" renderiza em design mode, "ADVISORY" em real_operation.

---

## F3 · Continuação refino de formações (Phase 2 do trabalho anterior)

A rodada anterior fechou orientação + Poisson + Hungarian-lite. Faltam:

**`src/components/editor/SwarmGPTPanel.tsx`**

- UI de **orientação custom**: slider `pitchDeg` (−90..+90), input `yawDeg` (0..360), input `depth` (m), botão "Auto-mirar plateia" (calcula yaw da `useActiveVenue.audienceCenter`).
- Chip por formação: ícone wall/floor/tilt + ângulos.

**`src/lib/formationMaterializer.ts`**

- Plugar `trajectoryOptimizer.ts` existente (vel/accel/jerk/separation) como pass opcional após o greedy assign — botão "Otimizar trajetórias" na UI.
- **Hungarian completo** (Munkres O(N³)) para N ≤ 256; manter greedy para N > 256.
- **Pad reuse correto** quando count muda: preservar pads existentes que ainda fazem sentido, criar/remover só o delta.

**`src/lib/formationSampler.ts`**

- Adicionar **Lloyd relaxation** (2 iterações) após Poisson para distribuir resíduos.
- Detectar quando `candidates < N` e relaxar `r` em 10% até atingir N (max 4 retries).

**`supabase/functions/generate-formation/index.ts`**

- Validação client-side: count exato, centroid normalizado, `minSeparation ≥ 2m`, aspect-ratio preservado.
- Auto-repair: se LLM retorna pontos faltando, preenche com Poisson na máscara do shape.

### Testes

- `src/lib/__tests__/formationSamplerLloyd.spec.ts` — densidade uniforme após Lloyd.
- `src/lib/__tests__/formationMaterializerHungarian.spec.ts` — N=64 sem cruzamentos vs greedy.
- `src/lib/__tests__/formationOrientationCustom.spec.ts` — pitch/yaw arbitrários produzem matriz correta.

---

## Fora de escopo
- ARM/FIRE/E-STOP, safetyStateMachine, CommandBus, workMode transitions
- Lovable Cloud schemas / RLS / edge function deploy
- exportEngine VVIZ coords (já corretos)
- Geometric formations (já estáveis)

## Ordem de execução
1. **F1** (bug visual de impacto imediato — Mine/Comet)
2. **F2** (destrava JOI — produtividade do usuário)
3. **F3** (refino contínuo — pode ser iterado depois)

Cada frente é independente; F1 e F2 podem rodar em paralelo se preferir.
