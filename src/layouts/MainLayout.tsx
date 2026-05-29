import { Outlet, useLocation } from 'react-router-dom';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import minasfxLogo from '@/assets/minasfx-logo-white.png';
import { useDisplayStore } from '@/store/useDisplayStore';
import { ambientSound } from '@/lib/ambientSound';
import { useEffect, useRef, useState, lazy, Suspense } from 'react';

// DockBar and the toggle icons are lazy to keep lucide-react out of the sync bundle.
const DockBar = lazy(() => import('@/components/DockBar'));

// Inline SVGs for toggle buttons — avoid lucide-react in the critical JS path.
const PanelLeftClose = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">
    <rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m16 15-3-3 3-3" />
  </svg>
);
const PanelLeft = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">
    <rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" />
  </svg>
);
const Menu = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">
    <line x1="4" x2="20" y1="12" y2="12" /><line x1="4" x2="20" y1="6" y2="6" /><line x1="4" x2="20" y1="18" y2="18" />
  </svg>
);

// RenderCounterOverlay (dev) removido — Joi é produto final, sem instrumentação dev.
const RenderCounterOverlay = () => null;

// Lazy-load heavy components that aren't needed for initial paint
import { lazyWithRetry } from '@/lib/lazyWithRetry';
const AppSidebar = lazyWithRetry(() => import('@/components/AppSidebar').then(m => ({ default: m.AppSidebar })));
const FXKAssistant = lazyWithRetry(() => import('@/components/FXKAssistant').then(m => ({ default: m.FXKAssistant })));

function SidebarToggleButton() {
  const { state, toggleSidebar } = useSidebar();
  const collapsed = state === 'collapsed';
  return (
    <button
      onClick={toggleSidebar}
      className="flex items-center justify-center h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.04] transition-all active:scale-90"
      title={collapsed ? 'Expandir menu' : 'Recolher menu'}
    >
      {collapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
    </button>
  );
}

function MobileSidebarTrigger() {
  const { toggleSidebar } = useSidebar();
  return (
    <button
      onClick={toggleSidebar}
      className="flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all active:scale-90"
      title="Menu"
    >
      <Menu className="h-4.5 w-4.5" />
    </button>
  );
}

export default function MainLayout() {
  const location = useLocation();
  const isEditor = location.pathname === '/skycanvas';
  const isCommand = location.pathname === '/command';
  const commandImmersive = isCommand;
  const isMobile = useIsMobile();
  const prevPathRef = useRef(location.pathname);
  const [humStarted, setHumStarted] = useState(false);

  // Page transition state machine
  const [transitionPhase, setTransitionPhase] = useState<'idle' | 'dissolve-out' | 'materialize-in'>('idle');
  const [displayedPath, setDisplayedPath] = useState(location.pathname);
  const transitionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const backlight = useDisplayStore(s => s.backlight);

  const showDock = !isEditor && !isCommand && !isMobile;
  const showMobileDock = !isEditor && !isCommand && isMobile;

  // Start ambient hum on first user gesture
  useEffect(() => {
    if (humStarted) return;
    const handler = () => {
      ambientSound.startHum();
      setHumStarted(true);
      document.removeEventListener('click', handler);
    };
    document.addEventListener('click', handler, { once: true });
    return () => document.removeEventListener('click', handler);
  }, [humStarted]);

  // Route change: holographic dissolve-out → materialize-in
  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      ambientSound.play('nav');

      // Phase 1: dissolve out current content
      setTransitionPhase('dissolve-out');

      if (transitionTimeout.current) clearTimeout(transitionTimeout.current);

      transitionTimeout.current = setTimeout(() => {
        // Phase 2: swap content & materialize in
        setDisplayedPath(location.pathname);
        setTransitionPhase('materialize-in');

        transitionTimeout.current = setTimeout(() => {
          setTransitionPhase('idle');
        }, 700);
      }, 350);

      prevPathRef.current = location.pathname;
    }
    return () => {
      if (transitionTimeout.current) clearTimeout(transitionTimeout.current);
    };
  }, [location.pathname]);

  // handlePanic removido com o botão PANIC do editor.
  // E-STOP físico vive em /command via uiCommandGateway.

  return (
    <SidebarProvider defaultOpen={!isMobile}>
      <div
        className="h-[100dvh] flex w-full bg-background br2049-vignette overflow-hidden"
        style={{ filter: `brightness(${backlight / 100})` }}
      >
        {!commandImmersive && !isEditor && (
          <Suspense fallback={null}>
            <AppSidebar />
          </Suspense>
        )}

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* ARMED banner intentionally removed from editor chrome.
              Editor is a pure design/composition surface — disparos e hardware vivem só em /command. */}

          {/* Header */}
          {!commandImmersive && !isEditor && (
            <header
              role="banner"
              className="flex items-center border-b px-3 shrink-0 relative overflow-hidden h-10"
              style={{
                background: 'rgba(8, 10, 14, 0.85)',
                backdropFilter: 'blur(48px) saturate(1.8)',
                WebkitBackdropFilter: 'blur(48px) saturate(1.8)',
                borderColor: 'hsl(32 100% 50% / 0.06)',
              }}
            >
              <div className="absolute inset-0 animate-holographic-scan pointer-events-none opacity-20" />
              {isMobile ? (
                <MobileSidebarTrigger />
              ) : (
                <SidebarToggleButton />
              )}
              <div className="ml-3 flex items-center gap-2 relative z-10">
                <div className="h-1.5 w-1.5 rounded-full animate-pulse" style={{ background: 'hsl(32 100% 50%)', boxShadow: '0 0 6px hsl(32 100% 50% / 0.5)' }} />
                <span className="text-[10px] font-mono tracking-widest uppercase" style={{ color: 'hsl(32 100% 50% / 0.8)', textShadow: '0 0 8px hsl(32 100% 50% / 0.3)' }}>
                  FX KONTROL
                </span>
              </div>
              <div className="ml-auto flex items-center gap-2 relative z-10">
                <img src={minasfxLogo} alt="MinasFX" className="h-4 object-contain opacity-60" />
              </div>
            </header>
          )}

          <main role="main" className={`${(isEditor || isCommand) ? 'flex-1 min-h-0 overflow-hidden' : 'flex-1 overflow-auto p-4 md:p-6'} relative`}
            style={showDock || showMobileDock ? { paddingBottom: '72px' } : undefined}>
            {(isEditor || isCommand) ? (
              <Outlet />
            ) : (
              <>
                {transitionPhase !== 'idle' && (
                  <div className="absolute inset-0 pointer-events-none z-50 animate-page-sweep" />
                )}
                <div
                  key={displayedPath}
                  className={`h-full ${
                    transitionPhase === 'dissolve-out'
                      ? 'animate-page-dissolve-out'
                      : transitionPhase === 'materialize-in'
                        ? 'animate-page-materialize-in'
                        : ''
                  }`}
                >
                  <Outlet />
                </div>
              </>
            )}
          </main>
        </div>
      </div>

      {/* Overlays OUTSIDE the filtered div so position:fixed works correctly */}
      <Suspense fallback={null}>
        <FXKAssistant />
      </Suspense>

      {/* PANIC floating button removed — Editor é zona de criação;
          E-STOP físico só em /command (rota dedicada, intertravamentos completos). */}

      {(showDock || showMobileDock) && <Suspense fallback={null}><DockBar /></Suspense>}

      {/* Dev-only render counter overlay */}
      <Suspense fallback={null}>
        <RenderCounterOverlay />
      </Suspense>
    </SidebarProvider>
  );
}
