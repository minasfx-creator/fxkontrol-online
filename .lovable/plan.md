
## Escopo

Quatro frentes pequenas e independentes — só UI/conteúdo de presets, zero impacto em safety/CommandBus/workMode.

---

### 1. World Shows acessível no Mobile vertical

**Problema:** `MobileTabBar` (dock fixo bottom) não tem entrada para `worldshows`. Em mobile vertical, o usuário não consegue abrir o `VenueQuickSelector`.

**Mudança:**
- `src/components/editor/MobileTabBar.tsx`: adicionar tab `{ key: 'worldshows', icon: Globe, label: 'Praças', panelId: 'worldshows', accent: true }` em `TABS_LEFT` (antes de `timeline`) para destaque. `panelId: 'worldshows'` já é interceptado em `Index.handleTogglePanel` → abre `VenueQuickSelector` (overlay full screen, já tem `max-w-[90vw]` e `grid-cols-2` — funciona em vertical).
- `src/components/editor/mobileTabTypes.ts`: estender union `MobileTab` com `'worldshows'`.
- `VenueQuickSelector.tsx`: ajustar overlay para mobile (`top-[8%]` em telas <640px via `sm:top-[15%]`, `grid-cols-1 sm:grid-cols-2`, fechar-button maior — ver F3).

---

### 2. Refinar 8 World Show presets

**Diretrizes do usuário:**
- Mais detalhamento (mais cues).
- Menos intervalo entre disparos.
- Maioria ≤ 6" (evitar mortars 8/10/12").

**Mudança em `src/data/worldShowPresets.ts`:**

Tabela de substituição global (aplicada em **todos** os presets, mantendo intenção visual):

| Antes (id, caliber) | Depois (id, caliber) | Razão |
|---|---|---|
| `shell-08` (Nishiki 8") | `shell-03` (Kamuro 5") | mesma família visual |
| `shell-09` (Peony 8") | `shell-19` (Multi-Break 6") | mesmo color/break, menor |
| `shell-10` (Chrysanthemum 10") | `shell-17` (Dahlia 6") | flor radial menor |
| `shell-11` (Willow 10") | `shell-05` (Horsetail 6") | mesma família willow |
| `shell-12` (Grand Peony 12") | `shell-02` (Color Shell 6") | finale color shell |
| `shell-13` (Kamuro 12") | `shell-03` (Kamuro 5") | mesma família kamuro |
| `shell-14` (Palm 8") | `shell-17` (Dahlia 6") | radial 6" |

Adensamento (intervalos):
- `wavePattern` interval: dividir por 2 (0.5→0.25, 0.4→0.2, 0.3→0.15) com piso 0.08s (firing bus safety).
- `alternating` delay: dividir por 2 (2→1, 1.5→0.75).
- Pads vazios entre seções: inserir uma `wavePattern` adicional com 6" pequeno (`shell-17` ou `cake-02`) preenchendo gaps >5s para "mais detalhamento".

Validação: os 8 presets continuam batendo com `EFFECT_LIBRARY` (todos os novos ids já existem em `effectLibrary.ts`). `stats.calibers` em cada preset atualizado para `"3-6\""` (descritor textual).

Out-of-scope: regenerar `cues` count no `stats` (cosmético, ajusto se sobrar margem).

---

### 3. JOI — botão de fechar maior e fora do conflito do iPhone 16

**Problema:** botão `X` no header do `FXKAssistant.tsx` (linha 930) é 24×24px (`h-6 w-6`) com ícone 12px (`h-3 w-3`). Em iPhone 16 Pro, o painel JOI mobile fica colado no topo, e o botão conflita com Dynamic Island / status bar (área não-touch).

**Mudança em `src/components/FXKAssistant.tsx`:**

Quando `isMobile === true`:
- Header: aplicar `paddingTop: 'env(safe-area-inset-top)'` no container do painel mobile (procurar wrapper que define o painel mobile — linha ~840-890).
- Botão close (linha 927-932): em mobile, mover para **canto inferior-esquerdo** do painel como FAB flutuante 56×56px (`min-w-[56px] min-h-[56px]`), `bottom: max(16px, env(safe-area-inset-bottom))`, `left: 16px`, ícone `h-6 w-6`, `bg-destructive/15`, `border border-destructive/40`, `backdrop-blur`, `aria-label="Fechar JOI"`. Desktop mantém o `X` pequeno no header.
- Minimizar (linha 927-929): em mobile, renderizar como FAB 56×56 secundário ao lado do close (left 88px).
- Trash/Voice/Expand: ocultar/agrupar dentro de um menu "•••" em mobile (já existe lógica `isMobile` para `expanded`).

Resultado: em iPhone 16 o close fica longe do Dynamic Island, com área-toque grande e respeitando `safe-area-inset`.

---

### 4. UI/UX de acesso ao World Shows

**Mudança em `VenueQuickSelector.tsx`:**
- Mobile (< 640px): `top-[8%]`, `max-h-[85vh]`, `grid-cols-1`, cards mais altos (info maior), input `text-base` (evita zoom iOS), close button 44×44 com `aria-label`, footer com botão "Fechar" full-width 48px no rodapé.
- Adicionar chip "MOBILE — toque para selecionar" no header em telas pequenas.
- Animação `animate-scale-in` mantida.

---

## Detalhes técnicos

**Arquivos editados:**
1. `src/components/editor/MobileTabBar.tsx` — adiciona tab worldshows (1 linha em TABS_LEFT + import Globe).
2. `src/components/editor/mobileTabTypes.ts` — adiciona `'worldshows'` ao union.
3. `src/data/worldShowPresets.ts` — sed-like substituição de ids + redução de intervalos (8 presets, ~80 linhas tocadas).
4. `src/components/FXKAssistant.tsx` — close/minimize como FABs em mobile + safe-area-inset.
5. `src/components/editor/VenueQuickSelector.tsx` — responsivo mobile.

**Sem alteração em:** `EFFECT_LIBRARY`, renderers (`MineEffect`/`CometEffect`), `VenueShowOverlay`, edge functions, schema Cloud, safetyStateMachine, CommandBus, exportEngine.

**Testes:** smoke test garantindo que cada preset.generate() ainda retorna >0 cues e usa apenas ids existentes em `EFFECT_LIBRARY`. Arquivo novo: `src/data/__tests__/worldShowPresetsCaliber.spec.ts` validando que ≥80% dos cues por preset usam caliber ≤6".

Pronto para implementar.
