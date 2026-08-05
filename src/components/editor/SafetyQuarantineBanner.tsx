import { ShieldAlert } from 'lucide-react';
import { isSafetyQuarantineActive, SAFETY_QUARANTINE_MESSAGE } from '@/lib/safetyQuarantine';
import { useRealFireAuthorization } from '@/hooks/useRealFireAuthorization';

/**
 * Tarja persistente de quarentena de segurança (Fase 3 pendente).
 * Somente leitura — some quando a quarentena for desativada ou quando a
 * conta autenticada tiver autorização de disparo real.
 */
export default function SafetyQuarantineBanner() {
  const { authorized } = useRealFireAuthorization();

  if (authorized) return null;
  if (!isSafetyQuarantineActive()) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full flex items-center justify-center gap-2 px-3 py-1 text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-wider text-amber-100 border-b border-amber-400/40"
      style={{
        backgroundImage:
          'repeating-linear-gradient(45deg, hsl(45 100% 50% / 0.20) 0 10px, hsl(45 100% 50% / 0.08) 10px 20px)',
      }}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span className="truncate">{SAFETY_QUARANTINE_MESSAGE}</span>
    </div>
  );
}
