/**
 * MobileTabBar — the mobile editor's bottom bar: Timeline, Biblioteca, the
 * add-position button, Propriedades and Menu (every panel, by category).
 * Five fixed slots, nothing to scroll.
 */
import React, { useCallback, useState, useEffect } from 'react';
import { haptics } from '@/lib/haptics';
import { LayoutGrid, Clock, BookOpen, Settings2, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PanelId } from '@/components/editor/PanelTabBar';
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

const TABS_LEFT: { key: MobileTab; icon: typeof Clock; label: string }[] = [
  { key: 'timeline', icon: Clock, label: 'Timeline' },
  { key: 'assets', icon: BookOpen, label: 'Biblioteca' },
];
const TABS_RIGHT: { key: MobileTab; icon: typeof Clock; label: string }[] = [
  { key: 'properties', icon: Settings2, label: 'Props' },
  { key: 'more', icon: LayoutGrid, label: 'Menu' },
];

export default React.memo(function MobileTabBar({
  activeTab,
  onTabChange,
  panelHeight,
  onPanelHeightChange,
}: MobileTabBarProps) {
  const [wizardOpen, setWizardOpen] = useState(false);

  // Open the guided wizard from elsewhere (empty-state starter guide)
  useEffect(() => {
    const onOpen = () => { onTabChange(null); onPanelHeightChange('collapsed'); setWizardOpen(true); };
    window.addEventListener(OPEN_ADD_POSITION_WIZARD, onOpen);
    return () => window.removeEventListener(OPEN_ADD_POSITION_WIZARD, onOpen);
  }, [onTabChange, onPanelHeightChange]);

  const handleTabClick = useCallback((tab: MobileTab) => {
    haptics.tap();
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
  }, [activeTab, panelHeight, onTabChange, onPanelHeightChange]);

  const tab = ({ key, icon: Icon, label }: (typeof TABS_LEFT)[number]) => {
    const isActive = activeTab === key;
    return (
      <button
        key={key}
        onClick={() => handleTabClick(key)}
        aria-pressed={isActive}
        className={cn(
          'relative flex-1 flex flex-col items-center justify-center gap-0.5 rounded-xl min-h-[48px] active:scale-95 transition-transform',
          isActive && 'bg-primary/10',
        )}
      >
        <Icon className={cn('w-5 h-5 transition-colors', isActive ? 'text-primary' : 'text-muted-foreground')} />
        <span className={cn('text-[10px] font-medium transition-colors', isActive ? 'text-primary' : 'text-muted-foreground')}>{label}</span>
      </button>
    );
  };

  return (
    <>
      <div
        className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <nav aria-label="Menu do editor" className="pointer-events-auto glass-dock rounded-2xl mx-2 mb-2 px-1 py-1 flex items-center">
          {TABS_LEFT.map(tab)}
          <div className="flex-1 flex items-center justify-center">
            <button
              onClick={() => { haptics.select(); onTabChange(null); onPanelHeightChange('collapsed'); setWizardOpen(true); }}
              aria-label="Adicionar posição"
              className="relative w-12 h-12 -translate-y-1 rounded-full flex items-center justify-center active:scale-90 transition-all fab-glow-pulse"
              style={{
                background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.8))',
                boxShadow: '0 4px 16px hsl(var(--primary) / 0.4), 0 0 30px hsl(var(--primary) / 0.15)',
              }}
            >
              <Plus className="w-5 h-5 text-primary-foreground" strokeWidth={2.5} />
            </button>
          </div>
          {TABS_RIGHT.map(tab)}
        </nav>
      </div>

      {/* Add Position Wizard */}
      <AddPositionWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </>
  );
});
