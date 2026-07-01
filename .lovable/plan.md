# Gap & Bug Sweep — Triagem Cirúrgica (1–2h)

Escopo: 4 áreas escolhidas (Render 3D · Drones · Hardware/DMX · Safety/Cockpit). Sem refactor — só fechar gaps conhecidos, corrigir bugs de baixo risco e adicionar guard tests. Zero mudança em `workMode`, `SafetyStateMachine.transition`, ou contratos de comando.

## Método
1. **Diagnóstico (15 min)** — `rg` por `TODO`/`FIXME`/`@ts-expect-error`/`console.warn`/`// HACK` nas 4 áreas + `tsgo` + `vitest run` para baseline.
2. **Fix cirúrgico** — cada bug em commit lógico separado, atrás de fallback quando ambíguo.
3. **Guard test** — pelo menos 1 teste por fix não-trivial.
4. **Report final** — tabela do que fechou / o que ficou pendente pra rodada seguinte.

## Alvos por área (top-10 candidatos)

### Render 3D
1. **`ShellBurstVdlOverlay` — pistil não implementado**: parser já rota pistil pra `hasPistil/pistilColor`, mas overlay ignora. Adicionar `pistil` como esfera densa central (menor que petal, mesma janela).
2. **Petal ring z-fight / depthTest**: `depthTest={false}` em modificadores força overlay a aparecer *através* de terreno. Trocar para `depthTest={true}, depthWrite={false}` + `renderOrder` explícito.
3. **`effectVectorDebug` leak**: publishers em `CometEffect`/`MineEffect` publicam no mount mas nunca limpam no unmount (ring de 200 + TTL 1.5s protege, mas subscribers vazam se overlay desmonta mid-frame). Fechar `unsubscribe` no `useEffect` cleanup.
4. **`CakeShotModifiers` — tail direção**: tail em cakes usa `-y` fixo em vez do inverso do vetor do tubo. Alinhar com `computeRowFiring` angle.
5. **Behavior map Pass B (parcial)**: wiring de `resolveEffectVector` em `Salute` (debris) e `FallingLeaves` — 2 renderers restantes das 4 famílias declaradas.

### Drones & Formações
6. **`textFormation.ts` — kerning negativo colide**: kerning < 0 pode empurrar glyphs pra fora do canvas bounds → sample vazio. Clamp `letterSpacing >= -fontSize*0.15`.
7. **Materializer NN — determinismo**: greedy NN sem seed em tie-break; sortear ties por índice para runs reproduzíveis (export ↔ preview).

### Hardware/DMX
8. **`serialBridge` — write race em disconnect**: promise chain não cancela em `close()`; adicionar `AbortController` e drop de writes pendentes.
9. **WebUSB FTDI — baud divisor edge**: divisor 250k já correto, mas 200k (Pathport legado) cai em fallback errado. Adicionar caso explícito.
10. **`FXK32QAdapter` — reconnect não limpa handshake state**: `firmwareVersion` fica stale após replug. Reset em `onDisconnect`.

### Safety/Cockpit
11. **`GlobalSafetyBar` hash chip**: exibe `planHash` truncado mas não invalida quando ShowPlan muta sem `updatedAt` bump (edge do hash canonical ignorar `updatedAt` é *feature*, mas UI não mostra "dirty"). Adicionar dot amber quando `computedHash !== lastRecordedHash`.
12. **`safetyBlackBox.verifyChain` UI**: `/dev/blackbox-inspector` faz verify mas não expõe *qual* entry quebrou. Retornar `{ok, brokenIndex}`.
13. **`uiCommandGateway` — E-STOP idempotência**: dois E-STOP em <50ms produzem 2 entries no blackBox. Debounce 100ms no gateway (não no botão).

## Fora de escopo (rodada seguinte)
- Refactor de módulos, migrations Supabase, iOS Capacitor USB gaps profundos, novos Golden Shows, Pass B completo (17 famílias behavior map), any workMode/SSM change.

## Entregáveis
- Commits atômicos por fix (10–13 fixes)
- +8–12 testes novos em `src/**/__tests__/`
- Relatório final no chat: "fechados / adiados / novos gaps descobertos"
- `tsgo` limpo + suite verde
