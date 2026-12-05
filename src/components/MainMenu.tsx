/**
 * MainMenu — menu global sempre acessível (inclusive em /editor e /command).
 * Permite navegar entre áreas e sair da conta.
 */
import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Clapperboard, Crosshair, Rocket, TestTube, Flame, Cpu, Settings,
  CreditCard, Sparkles, LogOut, Menu, X, Tag,
} from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

type Item = { title: string; url: string; icon: typeof Menu; desc: string };

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: 'Operação',
    items: [
      { title: 'Editor 3D', url: '/editor', icon: Clapperboard, desc: 'Composição do show' },
      { title: 'Show Test', url: '/show-test', icon: Rocket, desc: 'Ensaio virtual' },
      { title: 'Command', url: '/command', icon: Crosshair, desc: 'Execução ao vivo' },
      { title: 'Field Test', url: '/field-test', icon: TestTube, desc: 'Teste em campo' },
      { title: 'Offline Fire', url: '/offline-fire', icon: Flame, desc: 'Disparo Showven' },
      { title: 'PCB Viewer', url: '/pcb-viewer', icon: Cpu, desc: 'Hardware M1' },
    ],
  },
  {
    label: 'Conta',
    items: [
      { title: 'Configurações', url: '/settings', icon: Settings, desc: 'Preferências' },
      { title: 'Assinatura', url: '/billing', icon: CreditCard, desc: 'Plano e faturas' },
      { title: 'Créditos IA', url: '/ai-credits', icon: Sparkles, desc: 'Saldo de IA' },
      { title: 'Planos', url: '/pricing', icon: Tag, desc: 'Comparar planos' },
    ],
  },
];

export default function MainMenu() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const inEditor = location.pathname.startsWith('/editor');

  const go = (url: string) => {
    setOpen(false);
    navigate(url);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir menu principal"
        className={cn(
          "fixed z-[9998] h-11 w-11 rounded-full flex items-center justify-center border border-primary/25 bg-background/80 text-foreground/80 backdrop-blur-md shadow-lg transition-all hover:text-primary hover:border-primary/50 active:scale-95",
          // In the editor: at the foot of the menu rail (desktop) or above the
          // bottom bar (phone), never over the timeline or the tabs.
          inEditor ? "left-3 bottom-[calc(var(--fxk-timeline-h,76px)+12px)] max-md:bottom-[88px] max-md:left-2" : "left-3 bottom-3",
          // On a phone the open Joi panel covers this corner: step aside instead of sitting on its input.
          "max-md:[html[data-joi-panel]_&]:hidden",
        )}
      >
        <Menu className="h-5 w-5" />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[300px] p-0 flex flex-col">
          <SheetHeader className="px-4 pt-4 pb-3 border-b border-border/40 text-left">
            <SheetTitle className="text-sm font-bold tracking-wide">Menu principal</SheetTitle>
            {user?.email && (
              <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
            )}
          </SheetHeader>

          <nav className="flex-1 overflow-y-auto py-2">
            {GROUPS.map(group => (
              <div key={group.label} className="mb-2">
                <p className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/60">
                  {group.label}
                </p>
                {group.items.map(({ title, url, icon: Icon, desc }) => {
                  const active = location.pathname === url;
                  return (
                    <button
                      key={url}
                      type="button"
                      onClick={() => go(url)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors',
                        active ? 'bg-primary/10 text-primary' : 'text-foreground/85 hover:bg-muted/40',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium truncate">{title}</span>
                        <span className="block text-[10px] text-muted-foreground truncate">{desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="border-t border-border/40 p-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full flex items-center justify-center gap-2 h-9 rounded-lg text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
            >
              <X className="h-3.5 w-3.5" /> Fechar
            </button>
            <button
              type="button"
              onClick={async () => { setOpen(false); await signOut(); navigate('/auth'); }}
              className="w-full flex items-center justify-center gap-2 h-10 rounded-lg border border-destructive/30 text-[13px] font-medium text-destructive hover:bg-destructive/10 transition-colors"
            >
              <LogOut className="h-4 w-4" /> Sair da conta
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
