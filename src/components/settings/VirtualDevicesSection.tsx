import { useState } from 'react';
import { Lightbulb, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createVirtualLab, toggleVirtualLight } from '@/lib/diagnostics/virtualDevices';

export function VirtualDevicesSection() {
  const [lab, setLab] = useState(createVirtualLab);
  const count = lab.devices.filter(d => d.illuminated).length;
  return (
    <section className="rounded-md border border-border bg-card p-4 space-y-3" aria-label="Laboratório Virtual Devices">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">FXK Virtual Devices</h2>
        <span className="text-xs font-medium text-muted-foreground">EXCLUSIVAMENTE VIRTUAL</span>
      </div>
      <p className="text-xs text-muted-foreground">Laboratório de interface: oito lâmpadas ilustrativas. Nenhum dispositivo físico, Bluetooth, rede ou cue é conectado.</p>
      <p role="status" className="text-xs text-muted-foreground">{count} de {lab.devices.length} ilustrações acesas</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {lab.devices.map(device => (
          <div key={device.id} className="rounded-md border border-border p-3 space-y-2">
            <div className="flex items-center gap-2">
              <Lightbulb aria-hidden="true" className={device.illuminated ? 'h-5 w-5 text-amber-400' : 'h-5 w-5 text-muted-foreground'} />
              <span className="text-xs font-medium">Virtual {String(device.id).padStart(2, '0')}</span>
            </div>
            <p className="text-xs text-muted-foreground">{device.illuminated ? 'Acesa (virtual)' : 'Apagada (virtual)'}</p>
            <Button type="button" size="sm" variant="outline" className="w-full min-h-10"
              aria-label={`${device.illuminated ? 'Apagar' : 'Acender'} lâmpada virtual ${device.id}`}
              aria-pressed={device.illuminated}
              onClick={() => setLab(previous => toggleVirtualLight(previous, device.id))}>
              {device.illuminated ? 'Apagar' : 'Acender'}
            </Button>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold">Histórico local</h3>
        <Button type="button" size="sm" variant="outline" onClick={() => setLab(createVirtualLab())}>
          <RotateCcw className="mr-1 h-3 w-3" aria-hidden="true" /> Reiniciar
        </Button>
      </div>
      <div className="max-h-48 overflow-y-auto rounded-md border border-border p-2 text-xs">
        {lab.events.length === 0 ? <p className="text-muted-foreground">Nenhuma interação virtual registrada.</p> : (
          <ol className="space-y-1">{lab.events.map(event => (
            <li key={event.sequence} className="text-muted-foreground">#{event.sequence} · Virtual {String(event.device).padStart(2, '0')} · {event.illuminated ? 'Acesa' : 'Apagada'}</li>
          ))}</ol>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Os estados e eventos existem apenas na memória desta interface e são descartados ao sair. Não representam telemetria ou acionamento reais.</p>
    </section>
  );
}
