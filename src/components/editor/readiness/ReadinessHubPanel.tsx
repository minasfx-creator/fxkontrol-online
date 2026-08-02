/**
 * ReadinessHubPanel — consolida os três painéis de prontidão que antes
 * apareciam como entradas separadas no /command (VERIFY, EXPORT, READINESS).
 *
 * Eram três telas respondendo à mesma pergunta operacional ("posso seguir?"),
 * espalhadas em três grupos distintos do menu. Aqui viram abas de um painel só.
 * Nenhuma lógica de verificação foi reescrita — cada aba monta o painel
 * existente, lazy, para não pagar custo das três de uma vez.
 */
import { lazy, Suspense, useState } from 'react';
import { Shield, FileOutput, Gauge, Loader2 } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

const VerificationBar = lazy(() => import('@/components/editor/VerificationBar'));
const ShowPlanInspector = lazy(() => import('@/components/editor/ShowPlanInspector'));
const ExportReadinessPanel = lazy(() => import('@/components/editor/ExportReadinessPanel'));
const ReadinessDashboard = lazy(() => import('@/components/editor/ReadinessDashboard'));

export type ReadinessTabId = 'verify' | 'export' | 'system';

const TABS: Array<{ id: ReadinessTabId; label: string; icon: typeof Shield }> = [
  { id: 'verify', label: 'VERIFY', icon: Shield },
  { id: 'export', label: 'EXPORT', icon: FileOutput },
  { id: 'system', label: 'SISTEMA', icon: Gauge },
];

function Fallback() {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-ds-label text-muted-foreground" role="status" aria-live="polite">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      Carregando…
    </div>
  );
}

export default function ReadinessHubPanel({ initialTab = 'verify' }: { initialTab?: ReadinessTabId }) {
  const [active, setActive] = useState<ReadinessTabId>(initialTab);

  return (
    <Tabs
      value={active}
      onValueChange={(v) => setActive(v as ReadinessTabId)}
      className="flex flex-col h-full min-h-0"
    >
      <TabsList className="w-full justify-start gap-1 shrink-0" aria-label="Prontidão do sistema">
        {TABS.map(({ id, label, icon: Icon }) => (
          <TabsTrigger key={id} value={id} className="min-h-[44px] gap-2 text-ds-label">
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </TabsTrigger>
        ))}
      </TabsList>

      <div className="flex-1 min-h-0 overflow-auto">
        <TabsContent value="verify" className="mt-0 h-full">
          {active === 'verify' && (
            <Suspense fallback={<Fallback />}>
              <div className="flex flex-col h-full">
                <VerificationBar />
                <div className="flex-1 overflow-auto">
                  <ShowPlanInspector />
                </div>
              </div>
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="export" className="mt-0 h-full">
          {active === 'export' && (
            <Suspense fallback={<Fallback />}>
              <ExportReadinessPanel />
            </Suspense>
          )}
        </TabsContent>

        <TabsContent value="system" className="mt-0 h-full">
          {active === 'system' && (
            <Suspense fallback={<Fallback />}>
              <ReadinessDashboard />
            </Suspense>
          )}
        </TabsContent>
      </div>
    </Tabs>
  );
}
