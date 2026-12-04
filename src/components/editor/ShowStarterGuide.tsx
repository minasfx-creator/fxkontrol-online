/**
 * ShowStarterGuide — empty-state coach for a brand-new show.
 *
 * An empty project used to open on a blank sky with no hint of what to do.
 * This card explains the three steps and launches the guided placement wizard
 * (same flow on desktop and mobile) or the example shows.
 * It disappears for good as soon as the show has a position or a cue.
 */
import React, { useState } from 'react';
import { MapPin, Sparkles, Play, X, Globe } from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import { cn } from '@/lib/utils';
import { openAddPositionWizard } from '@/lib/addPositionWizardEvents';


const STEPS = [
  { icon: MapPin, title: 'Posicione', desc: 'Toque no chão onde ficam os fogos' },
  { icon: Sparkles, title: 'Escolha os efeitos', desc: 'Shells, cakes, mines e mais' },
  { icon: Play, title: 'Assista', desc: 'Veja o show no céu 3D' },
] as const;

interface ShowStarterGuideProps {
  onOpenExamples?: () => void;
  compact?: boolean;
}

export default React.memo(function ShowStarterGuide({ onOpenExamples, compact }: ShowStarterGuideProps) {
  const isEmpty = useProjectStore(s => s.positions.length === 0 && s.timelineItems.length === 0);
  const isPlacing = useProjectStore(s => s.editorMode !== 'select');
  const [dismissed, setDismissed] = useState(false);

  if (!isEmpty || isPlacing || dismissed) return null;

  return (
    <div
      className="fxk-starter-guide absolute inset-0 z-30 flex items-center justify-center pointer-events-none px-4"
      data-testid="show-starter-guide"
    >
      <div
        role="region"
        aria-label="Comece seu show"
        className={cn(
          'pointer-events-auto relative w-full rounded-2xl border border-primary/20 shadow-2xl animate-in fade-in zoom-in-95 duration-300',
          compact ? 'max-w-[340px] p-4' : 'max-w-[420px] p-5',
        )}
        style={{ background: 'rgba(10, 12, 18, 0.92)', backdropFilter: 'blur(24px)' }}
      >
        <button
          onClick={() => setDismissed(true)}
          aria-label="Fechar guia"
          className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground bg-white/5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Novo show</p>
        <h2 className="text-lg font-bold text-foreground mt-0.5">Seu primeiro show em 3 passos</h2>
        <ol className="mt-3 space-y-2">
          {STEPS.map(({ icon: Icon, title, desc }, i) => (
            <li key={title} className="flex items-center gap-3">
              <span className="w-8 h-8 shrink-0 rounded-xl flex items-center justify-center bg-primary/10 border border-primary/20">
                <Icon className="w-4 h-4 text-primary" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground leading-tight">{i + 1}. {title}</p>
                <p className="text-[11px] text-muted-foreground leading-tight">{desc}</p>
              </div>
            </li>
          ))}
        </ol>
        <button
          onClick={openAddPositionWizard}
          className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-primary-foreground bg-primary active:scale-[0.98] transition-transform"
          style={{ boxShadow: '0 4px 20px hsl(var(--primary) / 0.35)' }}
        >
          <MapPin className="w-4 h-4" /> Posicionar fogos
        </button>
        {onOpenExamples && (
          <button
            onClick={onOpenExamples}
            className="mt-2 w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-muted-foreground border border-border/40 hover:text-foreground active:scale-[0.98] transition-all"
          >
            <Globe className="w-3.5 h-3.5" /> Ver shows de exemplo
          </button>
        )}
      </div>
    </div>
  );
});
