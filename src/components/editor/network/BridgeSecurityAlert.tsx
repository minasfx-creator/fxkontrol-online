/**
 * BridgeSecurityAlert — inline security advisory for the hardware bridge.
 * Renders a severity-coloured banner describing the bridge connection status.
 * Used by PlatformStatus (full) and DevicePairingPanel (compact).
 */
import { ShieldAlert, ShieldCheck, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BridgeSecurityDiagnostic } from '@/lib/bridgeGateway';

interface Props {
  diagnostic: BridgeSecurityDiagnostic;
  /** Compact: single-line chip instead of full card */
  compact?: boolean;
}

const SEVERITY_STYLES = {
  error:   { bg: 'bg-red-500/10 border-red-500/30 text-red-400',     Icon: ShieldAlert },
  warning: { bg: 'bg-amber-500/10 border-amber-500/30 text-amber-400', Icon: AlertTriangle },
  info:    { bg: 'bg-sky-500/10 border-sky-500/30 text-sky-400',      Icon: Info },
  ok:      { bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400', Icon: ShieldCheck },
} as const;

export default function BridgeSecurityAlert({ diagnostic, compact = false }: Props) {
  const sev = (diagnostic.severity ?? 'info') as keyof typeof SEVERITY_STYLES;
  const { bg, Icon } = SEVERITY_STYLES[sev] ?? SEVERITY_STYLES.info;

  if (compact) {
    return (
      <div className={cn('flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono', bg)}>
        <Icon className="w-3 h-3 shrink-0" />
        <span className="truncate">{diagnostic.summary}</span>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col gap-2 p-3 rounded-lg border text-xs font-mono', bg)}>
      <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[10px]">
        <Icon className="w-4 h-4 shrink-0" />
        Bridge Security — {sev.toUpperCase()}
      </div>

      <p className="text-[11px] leading-relaxed opacity-90">{diagnostic.summary}</p>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[9px] opacity-70">
        <dt>Endpoint</dt>
        <dd className="truncate">{diagnostic.endpoint}</dd>
        <dt>Secure context</dt>
        <dd>{diagnostic.isSecureContext ? 'YES' : 'NO'}</dd>
        <dt>iOS PWA compat</dt>
        <dd>{diagnostic.compatibleWithIOSPwa ? 'YES' : 'NO'}</dd>
        {diagnostic.mdnsHost && (
          <>
            <dt>mDNS host</dt>
            <dd>YES</dd>
          </>
        )}
      </dl>

      {diagnostic.recommendedAction && (
        <p className="text-[9px] opacity-60 italic">{diagnostic.recommendedAction}</p>
      )}
    </div>
  );
}
