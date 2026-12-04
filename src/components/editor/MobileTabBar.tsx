/**
 * MobileTabBar — Unified dock bar with central FAB for mobile editor.
 * Features: horizontally scrollable tabs, FAB creation button, long-press context menu.
 */
import React, { useCallback, useRef, useState, useEffect } from 'react';
import { haptics } from '@/lib/haptics';
import { Sparkles, Cpu, Smartphone, Map, LayoutGrid, Clock, Layers, Settings2, Plus, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLiveSfxStore } from '@/store/useLiveSfxStore';
import { PANEL_SECTIONS, type PanelId } from '@/components/editor/PanelTabBar';
import DockContextMenu from './DockContextMenu';
import AddPositionWizard from './AddPositionWizard';
import { OPEN_ADD_POSITION_WIZARD } from '@/lib/addPositionWizardEvents';

import type { MobileTab } from './mobileTabTypes';
export type { MobileTab } from './mobileTabTypes';

interface MobileTabBarProps {
  activeTab: MobileTab | null;
  onTabChange: (tab: MobileTab | null) => void;
  onOpenPanel: (id: PanelId) => void;
  panelHeight: 'collapsed' | 'half' | 'full';
  onPanelHeightChange: (h: 'collapsed' | 'half' | 'full') => void;
}

// Tabs split: left group, then FAB, then right group
const TABS_LEFT: { key: MobileTab; icon: typeof Sparkles; label: string; panelId?: PanelId; accent?: boolean }[] = [
  { key: 'timeline', icon: Clock, label: 'Timeline' },
  { key: 'assets', icon: Layers, label: 'Assets' },
];
const TABS_RIGHT: { key: MobileTab; icon: typeof Sparkles; label: string; panelId?: PanelId; accent?: boolean }[] = [
  { key: 'livefx', icon: Sparkles, label: 'Live FX', panelId: 'livefiring', accent: true },
  { key: 'controllers', icon: Cpu, label: 'Control', panelId: 'controllers' },
  { key: 'remote', icon: Smartphone, label: 'Remote', panelId: 'remotecontrol' },
  { key: 'fieldmap', icon: Map, label: 'Map', panelId: 'fieldmap' },
  { key: 'properties', icon: Settings2, label: 'Props' },
  { key: 'more', icon: LayoutGrid, label: 'Painéis' },
];
const ALL_TABS = [...TABS_LEFT, ...TABS_RIGHT];

// Swipe category cycling
const CATEGORY_NAMES = PANEL_SECTIONS.map(s => s.title);

export default React.memo(function MobileTabBar({
  activeTab,
  onTabChange,
  onOpenPanel,
  panelHeight,
  onPanelHeightChange,
}: MobileTabBarProps) {
  const activeEffectsCount = useLiveSfxStore(s => s.activeEffects.length);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [categoryIndex, setCategoryIndex] = useState(0);
  const [swipeLabel, setSwipeLabel] = useState<string | null>(null);
  const swipeLabelTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const [showScrollHint, setShowScrollHint] = useState(false);

  // Open the guided wizard from elsewhere (empty-state starter guide)
  useEffect(() => {
    const onOpen = () => { onTabChange(null); onPanelHeightChange('collapsed'); setWizardOpen(true); };
    window.addEventListener(OPEN_ADD_POSITION_WIZARD, onOpen);
    return () => window.removeEventListener(OPEN_ADD_POSITION_WIZARD, onOpen);
  }, [onTabChange, onPanelHeightChange]);

  // Track scroll position to show/hide right arrow
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const onScroll = () => {
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
      setShowScrollHint(!atEnd);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // Long-press context menu state
  const [contextMenu, setContextMenu] = useState<{ tab: MobileTab; rect: DOMRect } | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);

  // Swipe tracking
  const swipeRef = useRef<{ startX: number; startY: number; started: boolean }>({ startX: 0, startY: 0, started: false });

  const handleTabClick = useCallback((tab: MobileTab) => {
    if (longPressFired.current) {
      longPressFired.current = false;
      return;
    }
    haptics.tap();
    const tabDef = ALL_TABS.find(t => t.key === tab);

    if (tabDef?.panelId) {
      if (activeTab === tab) {
        if (panelHeight === 'full') {
          onTabChange(null);
          onPanelHeightChange('collapsed');
        } else {
          onPanelHeightChange('full');
        }
      } else {
        onOpenPanel(tabDef.panelId);
        onTabChange(tab);
        onPanelHeightChange('full');
      }
      return;
    }

    // Tabs without panelId (timeline, assets, properties, more)
    if (activeTab === tab) {
      if (panelHeight === 'full') {
        onTabChange(null);
        onPanelHeightChange('collapsed');
      } else {
        onPanelHeightChange('full');
      }
    } else {
      onTabChange(tab);
      onPanelHeightChange(tab === 'more' ? 'full' : 'half');
    }
  }, [activeTab, panelHeight, onTabChange, onPanelHeightChange, onOpenPanel]);

  // --- Long press handlers ---
  const handleLongPressStart = useCallback((tab: MobileTab, e: React.TouchEvent | React.MouseEvent) => {
    if (tab === 'more') return;
    longPressFired.current = false;
    const target = e.currentTarget as HTMLElement;
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      haptics.success();
      setContextMenu({ tab, rect: target.getBoundingClientRect() });
    }, 400);
  }, []);

  const handleLongPressEnd = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  // --- Swipe handlers ---
  const handleSwipeStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0];
    swipeRef.current = { startX: touch.clientX, startY: touch.clientY, started: true };
  }, []);

  const handleSwipeEnd = useCallback((e: React.TouchEvent) => {
    if (!swipeRef.current.started) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - swipeRef.current.startX;
    const dy = touch.clientY - swipeRef.current.startY;
    swipeRef.current.started = false;

    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      setCategoryIndex(prev => {
        const next = dx < 0
          ? Math.min(prev + 1, CATEGORY_NAMES.length - 1)
          : Math.max(prev - 1, 0);

        setSwipeLabel(CATEGORY_NAMES[next]);
        if (swipeLabelTimeout.current) clearTimeout(swipeLabelTimeout.current);
        swipeLabelTimeout.current = setTimeout(() => setSwipeLabel(null), 1200);

        haptics.tap();

        const section = PANEL_SECTIONS[next];
        if (section?.items[0]) {
          onOpenPanel(section.items[0].id);
          onTabChange('more');
          onPanelHeightChange('full');
        }

        return next;
      });
    }
  }, [onOpenPanel, onTabChange, onPanelHeightChange]);

  const handleContextSelect = useCallback((id: PanelId) => {
    onOpenPanel(id);
    onTabChange('more');
    onPanelHeightChange('full');
  }, [onOpenPanel, onTabChange, onPanelHeightChange]);

  return (
    <>
      <div
        className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Swipe category indicator */}
        {swipeLabel && (
          <div className="pointer-events-none flex justify-center mb-2 animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
            <div
              className="px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.15em]"
              style={{
                background: 'hsl(var(--card) / 0.9)',
                backdropFilter: 'blur(24px)',
                color: 'hsl(var(--primary))',
                border: '1px solid hsl(var(--primary) / 0.15)',
                boxShadow: '0 4px 16px hsl(var(--primary) / 0.1)',
              }}
            >
              {swipeLabel}
            </div>
          </div>
        )}

        {/* Horizontally scrollable tab bar with edge fade */}
        <div className="relative mx-2 mb-2">
          {/* Left fade */}
          <div className="absolute left-0 top-0 bottom-0 w-6 z-10 pointer-events-none rounded-l-2xl" style={{ background: 'linear-gradient(to right, hsl(var(--background) / 0.7), transparent)' }} />
          {/* Right fade */}
          <div className="absolute right-0 top-0 bottom-0 w-6 z-10 pointer-events-none rounded-r-2xl" style={{ background: 'linear-gradient(to left, hsl(var(--background) / 0.7), transparent)' }} />
          {/* Scroll hint arrow */}
          {showScrollHint && (
            <div className="absolute right-1 top-1/2 -translate-y-1/2 z-20 pointer-events-none animate-pulse">
              <ChevronRight className="w-4 h-4 text-muted-foreground/40" />
            </div>
          )}
          <nav
            ref={navRef}
            className="pointer-events-auto glass-dock rounded-2xl px-1 py-1 overflow-x-auto no-scrollbar"
            onMouseLeave={() => setHoveredIndex(null)}
            onTouchStart={handleSwipeStart}
            onTouchEnd={handleSwipeEnd}
          >
            <div className="flex items-end justify-start gap-0.5 min-w-max">
              {/* Left tabs */}
              {TABS_LEFT.map(({ key, icon: Icon, label, accent }, index) => {
                const isActive = activeTab === key;
                return (
                  <button
                    key={key}
                    onClick={() => handleTabClick(key)}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onTouchStart={(e) => { setHoveredIndex(index); handleLongPressStart(key, e); }}
                    onTouchEnd={() => { handleLongPressEnd(); setTimeout(() => setHoveredIndex(null), 300); }}
                    onTouchCancel={() => { handleLongPressEnd(); setHoveredIndex(null); }}
                    className={cn(
                      "relative flex flex-col items-center justify-center py-1 px-2 rounded-xl min-h-[42px] min-w-[42px]",
                      "active:scale-90 transition-transform",
                      isActive && "bg-white/[0.04]",
                    )}
                  >
                    <div className="relative">
                      <Icon className={cn("w-5 h-5 transition-colors duration-200", isActive ? accent ? "text-accent" : "text-primary" : "text-muted-foreground/50")}
                        style={isActive ? { filter: `drop-shadow(0 0 6px ${accent ? 'hsl(var(--accent))' : 'hsl(var(--primary))'})` } : undefined}
                      />
                    </div>
                    <span className={cn("text-[8px] font-semibold mt-0.5 transition-colors duration-200", isActive ? accent ? "text-accent" : "text-primary" : "text-muted-foreground/35")}>{label}</span>
                    {isActive && <div className="absolute -bottom-0.5 w-1 h-1 rounded-full" style={{ background: 'hsl(var(--primary))', boxShadow: '0 0 4px hsl(var(--primary))' }} />}
                  </button>
                );
              })}

              {/* Central FAB */}
              <div className="flex items-center justify-center px-1">
                <button
                  onClick={() => { haptics.select(); onTabChange(null); onPanelHeightChange('collapsed'); setWizardOpen(true); }}
                  className="relative w-11 h-11 -translate-y-1.5 rounded-full flex items-center justify-center active:scale-90 transition-all fab-glow-pulse"
                  style={{
                    background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.8))',
                    boxShadow: '0 4px 16px hsl(var(--primary) / 0.4), 0 0 30px hsl(var(--primary) / 0.15)',
                  }}
                >
                  <Plus className="w-5 h-5 text-primary-foreground" strokeWidth={2.5} />
                </button>
              </div>

              {/* Right tabs */}
              {TABS_RIGHT.map(({ key, icon: Icon, label, accent }, index) => {
                const isActive = activeTab === key;
                return (
                  <button
                    key={key}
                    onClick={() => handleTabClick(key)}
                    onMouseEnter={() => setHoveredIndex(TABS_LEFT.length + 1 + index)}
                    onTouchStart={(e) => { setHoveredIndex(TABS_LEFT.length + 1 + index); handleLongPressStart(key, e); }}
                    onTouchEnd={() => { handleLongPressEnd(); setTimeout(() => setHoveredIndex(null), 300); }}
                    onTouchCancel={() => { handleLongPressEnd(); setHoveredIndex(null); }}
                    className={cn(
                      "relative flex flex-col items-center justify-center py-1 px-2 rounded-xl min-h-[42px] min-w-[42px]",
                      "active:scale-90 transition-transform",
                      isActive && "bg-white/[0.04]",
                    )}
                  >
                    <div className="relative">
                      <Icon className={cn("w-5 h-5 transition-colors duration-200", isActive ? accent ? "text-accent" : "text-primary" : "text-muted-foreground/50")}
                        style={isActive ? { filter: `drop-shadow(0 0 6px ${accent ? 'hsl(var(--accent))' : 'hsl(var(--primary))'})` } : undefined}
                      />
                      {key === 'livefx' && activeEffectsCount > 0 && (
                        <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] rounded-full bg-destructive text-destructive-foreground text-[8px] font-bold flex items-center justify-center px-0.5"
                          style={{ boxShadow: '0 0 6px hsl(var(--destructive) / 0.5)' }}>
                          {activeEffectsCount}
                        </span>
                      )}
                    </div>
                    <span className={cn("text-[8px] font-semibold mt-0.5 transition-colors duration-200", isActive ? accent ? "text-accent" : "text-primary" : "text-muted-foreground/35")}>{label}</span>
                    {isActive && <div className="absolute -bottom-0.5 w-1 h-1 rounded-full" style={{ background: accent ? 'hsl(var(--accent))' : 'hsl(var(--primary))', boxShadow: `0 0 4px ${accent ? 'hsl(var(--accent))' : 'hsl(var(--primary))'}` }} />}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Category dots indicator */}
        <div className="pointer-events-none flex justify-center gap-1 pb-1">
          {CATEGORY_NAMES.map((_, i) => (
            <div
              key={i}
              className="rounded-full transition-all duration-300"
              style={{
                width: i === categoryIndex ? 12 : 4,
                height: 4,
                background: i === categoryIndex ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground) / 0.2)',
              }}
            />
          ))}
        </div>
      </div>

      {/* Long-press context menu */}
      {contextMenu && (
        <DockContextMenu
          tab={contextMenu.tab}
          anchorRect={contextMenu.rect}
          onSelect={handleContextSelect}
          onDismiss={() => setContextMenu(null)}
        />
      )}

      {/* Add Position Wizard */}
      <AddPositionWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </>
  );
});
