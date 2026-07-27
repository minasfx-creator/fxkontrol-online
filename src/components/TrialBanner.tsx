import { Link } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { useSubscription } from '@/hooks/useSubscription';

export function TrialBanner() {
  const { isTrialing, trialDaysLeft } = useSubscription();
  const [dismissed, setDismissed] = useState(false);
  if (!isTrialing || dismissed) return null;
  return (
    <div className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-[11px] font-mono border-b"
      style={{ background: 'hsl(120 60% 30% / 0.15)', borderColor: 'hsl(120 60% 40% / 0.25)', color: 'hsl(120 70% 65%)' }}>
      <Sparkles className="h-3 w-3" />
      <span>Teste grátis — restam <strong>{trialDaysLeft}</strong> dia(s).</span>
      <Link to="/billing" className="underline">Gerenciar</Link>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Fechar aviso"
        className="ml-1 opacity-60 hover:opacity-100"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
