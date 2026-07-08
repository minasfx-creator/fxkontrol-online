## Diagnóstico da redundância atual

Levantamento feito nos 4 arquivos-chave (`AppSidebar.tsx`, `DockBar.tsx`, docks do editor, `CommandCenter.tsx`, `Settings.tsx`).

**Duplicações reais encontradas:**

1. **Sidebar × DockBar** — os 3 itens principais (Command, Editor 3D, Show Test) + Settings + Admin aparecem literalmente nos dois lugares. E `MainLayout` já esconde o DockBar em `/editor` e `/command`, então a Dock só existe onde a Sidebar também está — dupla navegação para o mesmo destino.
2. **Sidebar incompleta vs. rotas reais** — `Field Test`, `Offline Fire`, `PCB Viewer` estão na sidebar mas fora da Dock; nenhum agrupamento (tudo em "Módulos" flat).
3. **Editor 3D** — `TacticalDock`, `RotationDock`, `CommsDock` são três painéis flutuantes independentes, cada um com sua barra de arrastar, título, e sistema de persistência. Ferramentas de transform (Move/Rotate/Scale) aparecem no `TacticalDock` *e* também no gizmo do viewport.
4. **/command** — `GlobalSafetyBar` (topo global) mostra MODE/STATE/STATUS/DEV/HASH e o cockpit interno do CommandCenter repete vários desses chips (FPS, LINK, STATE) em um LCD próprio.
5. **Settings** — tabs planas sem agrupamento (Perfil, Hardware, Bridge, Segurança, Aparência, etc. tudo no mesmo nível).

## O que vou fazer

### 1. Sidebar como fonte única de navegação (`AppSidebar.tsx`)

Reagrupar os 6 itens em 3 seções semânticas alinhadas ao WorkMode (Design/Simulação/Operação):

```text
DESIGN         SIMULAÇÃO         OPERAÇÃO
├ Editor 3D    ├ Show Test       ├ Command
                                 ├ Field Test
                                 ├ Offline Fire
                                 └ PCB Viewer
```

- Cada grupo colapsável (`SidebarGroup` com `defaultOpen` = grupo do rota ativa).
- Rota ativa continua com dot cyan + glow — sem mudança de paleta.
- Footer (sound + user + logout) mantido; "Configurações" continua na seção Sistema.

### 2. DockBar deixa de ser navegação — vira **atalho contextual** (`DockBar.tsx`)

O DockBar atual replica a sidebar. Vou:

- **Remover** os itens de navegação (Command / Editor / Show Test / Settings / Admin).
- **Transformar** em barra flutuante de **ações rápidas por contexto**: E-STOP (só em rotas operacionais), toggle de som, toggle Assistant (JOI), atalho "voltar ao editor" quando estiver em outra página do design domain.
- Em rotas puramente de leitura (dashboards, settings) o DockBar simplesmente não monta.
- Isso elimina ~120 linhas duplicadas e libera o rodapé mobile.

### 3. Editor — consolidar 3 docks flutuantes em **um só painel modular**

Criar `EditorToolDock` (novo) que hospeda os três grupos hoje separados como abas verticais:

```text
┌─┐
│T│ Transform (ex-TacticalDock)
│R│ Rotation  (ex-RotationDock)
│C│ Comms     (ex-CommsDock)
└─┘
```

- Uma única barra arrastável, uma única persistência de posição.
- Remove atalhos duplicados (Move/Rotate/Scale que já existem no gizmo aparecem só quando a aba Transform está aberta).
- `RotationDock`/`CommsDock`/`TacticalDock` viram sub-componentes puros consumidos pelo novo host — **zero mudança de lógica**, só chrome.

### 4. `/command` — cockpit sem chips repetidos

- Remover do LCD interno do CommandCenter os chips que o `GlobalSafetyBar` já mostra (MODE, STATE, HASH). Manter só o que é específico do cockpit: FPS, PKT rate, RSSI 433/2.4G, U/CH.
- Padronizar todos os chips restantes com `.ds-status-*` do design system (hoje há classes ad-hoc misturadas).

### 5. Settings — 4 grupos, uma coluna de navegação lateral

Substituir as tabs planas por sidebar interna com 4 grupos:

```text
CONTA          HARDWARE         SEGURANÇA        SISTEMA
├ Perfil       ├ Bridge         ├ Auth 2FA       ├ Aparência
├ Preferências ├ FXK16 Field    ├ Auditoria      ├ Sound
                ├ DMX Budget                     └ Diagnóstico
```

Cada grupo colapsável; navegação por `?section=` na URL para deep-link.

## O que **NÃO** muda

- Nada do pipeline de safety (uiCommandGateway, GlobalSafetyBar, E-STOP hold-600ms, workMode).
- Paleta Vantablack + cyan-dessat 190°70%58% (Core memory).
- Rotas: nenhuma criada/deletada nesta rodada — só reagrupamento visual. (Aplicar o ROUTE_AUDIT.md fica para rodada dedicada.)
- Lógica de todas as páginas: só chrome de menu.
- Atalhos de teclado (V/W/E/R/L/A) do editor.

## Detalhes técnicos

- Novo componente: `src/components/editor/EditorToolDock.tsx` — recebe os 3 sub-docks como filhos, gerencia posição via `DraggableFloatingPanel` existente.
- `TacticalDock`/`RotationDock`/`CommsDock` mantidos mas exportam agora um `<TacticalDockContent />` sem `DraggableFloatingPanel` wrapper (backwards-compat mantida com prop `standalone`).
- `MainLayout.tsx`: substitui 3 `<Suspense>` por 1 `<EditorToolDock />`.
- `DockBar.tsx`: rewrite mínimo (~80 linhas) só com ações contextuais; `DOCK_MAIN`/`DOCK_SYSTEM` removidos.
- `AppSidebar.tsx`: refatorar `navItems` para `navGroups: { label; items }[]` e emitir `<SidebarGroup>` por grupo.
- `Settings.tsx`: envolver conteúdo em `<SidebarProvider>` interno + `useSearchParams` para `?section=`.
- Rodar `tsgo` + tests (`vitest run`) para garantir zero regressão.

## Escopo desta rodada

Fases 1, 2, 3, 5 em paralelo (arquivos independentes). Fase 4 (`/command` chip cleanup) por último porque depende de olhar os chips já novos do `GlobalSafetyBar` renderizados.

Aprovar para eu executar?