/**
 * PyroControllerCard — Stub overlay card for FXK16/FireOne/Showven controllers.
 * Real arm/fire UI lives in dedicated panels; this card is a launcher hint.
 */
import type { ActiveController } from '@/hooks/useActiveControllers';

export function PyroControllerCard(props: {
  controller: ActiveController;
  onClose: () => void;
  onOpenConsole: () => void;
}) {
  const { controller, onClose, onOpenConsole } = props;
  return (
    <div className="rounded-md border border-border bg-card/90 p-3 shadow-lg w-72">
      <div className="flex items-center justify-between">
        <div className="text-xs font-mono uppercase tracking-widest text-foreground">
          {controller.profile.label ?? controller.profile.kind}
        </div>
        <button onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">×</button>
      </div>
      <div className="mt-1 text-[10px] text-muted-foreground">Pyro controller online</div>
      <button
        onClick={onOpenConsole}
        className="mt-2 w-full rounded bg-primary/15 px-2 py-1 text-xs text-primary hover:bg-primary/25"
      >
        Open controls
      </button>
    </div>
  );
}
