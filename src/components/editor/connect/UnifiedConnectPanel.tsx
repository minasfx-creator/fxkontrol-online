/**
 * UnifiedConnectPanel — porta única de conexão de hardware.
 *
 * Substitui os cinco entry-points duplicados que existiam antes
 * (EasyConnectPanel, USBConnectionPanel, BLEDeviceScanner, QuickHardwarePanel,
 * WaveflamerPairingWizard) por UM painel com abas por transporte.
 *
 * Regras:
 *  • NÃO reescreve lógica de transporte — cada aba monta o painel existente,
 *    preservando comportamento validado em campo.
 *  • A aba é lazy: só o transporte visível paga custo de montagem (importante
 *    em celular, onde 5 painéis simultâneos disputavam Web Serial/BLE).
 *  • A aba inicial é derivada do `context` (pyro → descoberta geral,
 *    dmx → Art-Net/Waveflamer) para o operador não caçar aba em campo.
 */
import { lazy, Suspense, useState, useMemo } from 'react';
import { Cable, Bluetooth, Radio, Usb, Gauge, Loader2 } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { EasyConnectContext } from '@/components/editor/EasyConnectPanel';

const EasyConnectPanel = lazy(() => import('@/components/editor/EasyConnectPanel'));
const USBConnectionPanel = lazy(() => import('@/components/editor/USBConnectionPanel'));
const BLEDeviceScanner = lazy(() => import('@/components/editor/BLEDeviceScanner'));
const WaveflamerPairingWizard = lazy(() => import('@/components/editor/dmx/WaveflamerPairingWizard'));
const QuickHardwarePanel = lazy(() => import('@/components/editor/QuickHardwarePanel'));

export type ConnectTabId = 'discover' | 'usb' | 'ble' | 'dmx' | 'quick';

export interface UnifiedConnectPanelProps {
  /** Contexto operacional — define a aba inicial e filtra a descoberta. */
  context?: EasyConnectContext;
  /** Abas permitidas (default: todas). */
  tabs?: ConnectTabId[];
  /** Aba inicial explícita (sobrepõe a derivada do contexto). */
  initialTab?: ConnectTabId;
  compact?: boolean;
  className?: string;
  onClose?: () => void;
}

const TAB_META: Record<ConnectTabId, { label: string; icon: typeof Cable }> = {
  discover: { label: 'DESCOBRIR', icon: Radio },
  usb: { label: 'USB / SERIAL', icon: Usb },
  ble: { label: 'BLUETOOTH', icon: Bluetooth },
  dmx: { label: 'DMX / ART-NET', icon: Cable },
  quick: { label: 'CONTROLE RÁPIDO', icon: Gauge },
};

const ALL_TABS: ConnectTabId[] = ['discover', 'usb', 'ble', 'dmx', 'quick'];

function defaultTabFor(context: EasyConnectContext): ConnectTabId {
  if (context === 'dmx' || context === 'light') return 'dmx';
  return 'discover';
}

function TabFallback() {
  return (
    <div
      className="flex items-center justify-center gap-2 py-12 text-ds-label text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      Carregando transporte…
    </div>
  );
}

export default function UnifiedConnectPanel({
  context = 'all',
  tabs = ALL_TABS,
  initialTab,
  compact = false,
  className,
  onClose,
}: UnifiedConnectPanelProps) {
  const visibleTabs = useMemo(
    () => ALL_TABS.filter((t) => tabs.includes(t)),
    [tabs],
  );
  const [active, setActive] = useState<ConnectTabId>(() => {
    const preferred = initialTab ?? defaultTabFor(context);
    return visibleTabs.includes(preferred) ? preferred : visibleTabs[0] ?? 'discover';
  });
  const [wizardOpen, setWizardOpen] = useState(false);

  return (
    <div className={cn('flex flex-col h-full min-h-0', className)}>
      <Tabs
        value={active}
        onValueChange={(v) => setActive(v as ConnectTabId)}
        className="flex flex-col h-full min-h-0"
      >
        <TabsList
          className="w-full justify-start gap-1 overflow-x-auto shrink-0"
          aria-label="Transporte de conexão"
        >
          {visibleTabs.map((id) => {
            const Icon = TAB_META[id].icon;
            return (
              <TabsTrigger
                key={id}
                value={id}
                className="min-h-[44px] gap-2 text-ds-label"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{TAB_META[id].label}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>

        <div className="flex-1 min-h-0 overflow-auto">
          {/* Cada aba só monta quando ativa: evita que 4 transportes disputem
              o mesmo adaptador físico simultaneamente. */}
          <TabsContent value="discover" className="mt-2 h-full">
            {active === 'discover' && (
              <Suspense fallback={<TabFallback />}>
                <EasyConnectPanel context={context} compact={compact} onClose={onClose} />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="usb" className="mt-2 h-full">
            {active === 'usb' && (
              <Suspense fallback={<TabFallback />}>
                <USBConnectionPanel onClose={() => onClose?.()} />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="ble" className="mt-2 h-full">
            {active === 'ble' && (
              <Suspense fallback={<TabFallback />}>
                <BLEDeviceScanner context={context === 'all' ? 'general' : context} compact={compact} />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="dmx" className="mt-2 h-full">
            {active === 'dmx' && (
              <Suspense fallback={<TabFallback />}>
                <div className="p-3 space-y-3">
                  <p className="text-ds-label text-muted-foreground">
                    Assistente de pareamento Waveflamer / Art-Net: descobre nós na rede,
                    seleciona universo e testa o link antes do show.
                  </p>
                  <button
                    type="button"
                    onClick={() => setWizardOpen(true)}
                    className="min-h-[44px] w-full rounded-ds-md border border-border bg-secondary px-4 text-ds-label font-semibold ds-interactive ds-focus"
                  >
                    ABRIR ASSISTENTE DMX
                  </button>
                  <WaveflamerPairingWizard open={wizardOpen} onOpenChange={setWizardOpen} />
                </div>
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="quick" className="mt-2 h-full">
            {active === 'quick' && (
              <Suspense fallback={<TabFallback />}>
                <QuickHardwarePanel fs open onClose={() => onClose?.()} />
              </Suspense>
            )}
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
