import { useState } from 'react';
import { Bluetooth } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { inspectBluetoothCapability, type BluetoothAvailability, type BluetoothCapabilityApi } from '@/lib/diagnostics/browserBluetooth';

const descriptions: Record<BluetoothAvailability | 'idle', string> = {
  idle: 'Ainda não verificado.',
  insecure: 'O contexto atual não é seguro para Web Bluetooth.',
  unsupported: 'Web Bluetooth não está disponível neste ambiente.',
  available: 'O navegador informa disponibilidade nominal de Bluetooth.',
  unavailable: 'O navegador informa Bluetooth indisponível ou bloqueado.',
  unknown: 'A disponibilidade não pôde ser determinada.',
  error: 'A consulta de disponibilidade falhou.',
};

export function BluetoothCapabilitySection() {
  const [status, setStatus] = useState<BluetoothAvailability | 'idle'>('idle');
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const check = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const api = (navigator as Navigator & { bluetooth?: BluetoothCapabilityApi }).bluetooth;
      setStatus(await inspectBluetoothCapability(window.isSecureContext, api));
    } catch {
      setStatus('error');
    } finally {
      setCheckedAt(new Date().toLocaleTimeString('pt-BR'));
      setChecking(false);
    }
  };
  return (
    <div className="rounded-md border border-border bg-card p-4 space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><Bluetooth className="h-4 w-4" aria-hidden="true" /> Diagnóstico Bluetooth</h2>
      <p className="text-xs text-muted-foreground">Verifica somente a disponibilidade informada pelo navegador. Não identifica tomadas, não estabelece conexões nem controla equipamentos.</p>
      <div role="status" aria-live="polite" className="text-sm">
        {checking ? 'Verificando…' : descriptions[status]}
        {checkedAt && !checking && <p className="text-xs text-muted-foreground">Última consulta: {checkedAt}</p>}
      </div>
      <Button type="button" size="sm" variant="outline" disabled={checking} onClick={check}>{checking ? 'Verificando…' : 'Verificar Bluetooth'}</Button>
      <p className="text-xs text-muted-foreground">Disponibilidade do navegador não confirma compatibilidade com dispositivos, nem adequação para operação de efeitos especiais.</p>
    </div>
  );
}
