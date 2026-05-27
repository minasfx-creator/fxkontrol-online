/**
 * FXK16ConnectionPanel — Transport connection card for the FXK16 relay module.
 *
 * Surfaces the singleton useFXK16Bridge with a minimal operator UI:
 *   • Connection status badge (disconnected / connected / error)
 *   • Connect via USB (Web Serial) button
 *   • Connect via BLE button
 *   • Disconnect button
 *
 * The `compact` prop collapses padding and font sizes for embedding in
 * busy layouts like FieldTestPanel.
 *
 * State is managed by useFXK16Bridge (singleton). All other panels sharing
 * the same bridge (FXK16FieldPanel, PyroFireOnePanel, cueQueueRunner) see
 * the same connection without reconnecting.
 */

import { useCallback } from 'react';
import { Bluetooth, Cable, Unplug, Usb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useFXK16Bridge } from '@/hooks/useFXK16Bridge';
import { cn } from '@/lib/utils';

interface FXK16ConnectionPanelProps {
  compact?: boolean;
}

export function FXK16ConnectionPanel({ compact = false }: FXK16ConnectionPanelProps) {
  const { status, isFXK16, isConnected, connectUSB, connectBLE, disconnect } = useFXK16Bridge();

  const handleUSB = useCallback(async () => {
    await connectUSB();
  }, [connectUSB]);

  const handleBLE = useCallback(async () => {
    await connectBLE();
  }, [connectBLE]);

  const handleDisconnect = useCallback(async () => {
    await disconnect();
  }, [disconnect]);

  const statusColor = isConnected && isFXK16
    ? 'text-[hsl(150_70%_55%)]'
    : isConnected
    ? 'text-[hsl(45_100%_60%)]'
    : 'text-muted-foreground/50';

  const statusLabel = isConnected && isFXK16
    ? `FXK16 · ${status.transport ?? 'USB'}`
    : isConnected
    ? 'Conectando…'
    : 'Desconectado';

  return (
    <div
      className={cn(
        'rounded-lg border border-border/40 bg-card/40',
        compact ? 'p-2 space-y-1.5' : 'p-3 space-y-2.5',
      )}
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Cable className={cn('shrink-0', compact ? 'w-3 h-3' : 'w-3.5 h-3.5', statusColor)} />
          <span className={cn('font-mono font-bold tracking-[0.16em] uppercase', compact ? 'text-[9px]' : 'text-[10px]', statusColor)}>
            FXK16
          </span>
        </div>
        <Badge
          variant="outline"
          className={cn(
            'font-mono border-current',
            compact ? 'text-[8px] px-1 py-0' : 'text-[9px] px-1.5 py-0.5',
            statusColor,
          )}
        >
          {statusLabel}
        </Badge>
      </div>

      {/* Action buttons */}
      {!isConnected ? (
        <div className={cn('flex gap-1.5', compact && 'gap-1')}>
          <Button
            size="sm"
            variant="outline"
            onClick={handleUSB}
            className={cn(
              'flex-1 font-mono uppercase tracking-wider',
              compact ? 'h-6 text-[8px] px-1.5' : 'h-7 text-[9px] px-2',
            )}
          >
            <Usb className={compact ? 'w-2.5 h-2.5 mr-1' : 'w-3 h-3 mr-1'} />
            USB
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleBLE}
            className={cn(
              'flex-1 font-mono uppercase tracking-wider',
              compact ? 'h-6 text-[8px] px-1.5' : 'h-7 text-[9px] px-2',
            )}
          >
            <Bluetooth className={compact ? 'w-2.5 h-2.5 mr-1' : 'w-3 h-3 mr-1'} />
            BLE
          </Button>
        </div>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={handleDisconnect}
          className={cn(
            'w-full font-mono uppercase tracking-wider text-destructive border-destructive/30 hover:bg-destructive/10',
            compact ? 'h-6 text-[8px] px-2' : 'h-7 text-[9px] px-2',
          )}
        >
          <Unplug className={compact ? 'w-2.5 h-2.5 mr-1' : 'w-3 h-3 mr-1'} />
          Desconectar
        </Button>
      )}

      {/* Device info when connected */}
      {isConnected && isFXK16 && !compact && (
        <div className="text-[9px] font-mono text-muted-foreground/60 flex gap-3">
          {status.deviceModel && <span>MODEL: {status.deviceModel}</span>}
          {status.channelCount !== undefined && <span>CH: {status.channelCount}</span>}
          {status.rssi !== undefined && <span>RSSI: {status.rssi} dBm</span>}
        </div>
      )}
    </div>
  );
}

export default FXK16ConnectionPanel;
