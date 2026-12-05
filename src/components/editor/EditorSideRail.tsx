/**
 * EditorSideRail — the desktop editor's single menu.
 *
 * One rail of eight categories on the left. A category opens one side panel
 * next to the rail, with a tab for each of its panels; the panel last used in
 * a category is reopened. Nothing floats over the 3D view: the viewport is
 * laid out to the right of the rail and the panel.
 */
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { X, PanelTopOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PANEL_SECTIONS, sectionOf, type PanelId } from './PanelTabBar';

export const RAIL_WIDTH = 68;
export const SIDE_PANEL_WIDTH = 384;

const LAST_KEY = 'fxk-rail-last-panel';

function readLast(): Record<string, PanelId> {
  try { return JSON.parse(localStorage.getItem(LAST_KEY) || '{}'); } catch { return {}; }
}

interface EditorSideRailProps {
  activePanel: PanelId | null;
  onSelect: (id: PanelId | null) => void;
  onDetach?: () => void;
  /** The open panel's content. */
  children?: ReactNode;
}

export default function EditorSideRail({ activePanel, onSelect, onDetach, children }: EditorSideRailProps) {
  const openSection = sectionOf(activePanel);
  const last = useRef<Record<string, PanelId>>(readLast());

  useEffect(() => {
    if (!activePanel || !openSection) return;
    last.current[openSection.title] = activePanel;
    try { localStorage.setItem(LAST_KEY, JSON.stringify(last.current)); } catch { /* private mode */ }
  }, [activePanel, openSection]);

  const openCategory = useCallback((title: string) => {
    const section = PANEL_SECTIONS.find(s => s.title === title);
    if (!section) return;
    if (openSection?.title === title) { onSelect(null); return; }
    const remembered = last.current[title];
    onSelect(section.items.some(i => i.id === remembered) ? remembered : section.items[0].id);
  }, [openSection, onSelect]);

  return (
    <>
      <nav
        aria-label="Menu do editor"
        className="absolute left-0 z-40 flex flex-col items-stretch gap-0.5 px-1.5 py-2 border-r border-border/25 bg-card/95 backdrop-blur-xl"
        style={{ width: RAIL_WIDTH, top: 'var(--fxk-top-h)', bottom: 'var(--fxk-timeline-h)' }}
      >
        {PANEL_SECTIONS.map(section => {
          const Icon = section.icon;
          const on = openSection?.title === section.title;
          return (
            <button
              key={section.title}
              onClick={() => openCategory(section.title)}
              aria-pressed={on}
              title={section.title}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1 rounded-lg py-2 transition-colors',
                on ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted/40',
              )}
            >
              {on && <span className="absolute left-[-6px] top-2 bottom-2 w-[3px] rounded-r bg-primary" />}
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[9.5px] font-medium leading-none tracking-tight">{section.title}</span>
            </button>
          );
        })}
      </nav>

      {openSection && activePanel && (
        <section
          aria-label={openSection.title}
          className="absolute z-40 flex flex-col border-r border-border/25 bg-background/95 backdrop-blur-xl shadow-2xl"
          style={{ left: RAIL_WIDTH, width: SIDE_PANEL_WIDTH, top: 'var(--fxk-top-h)', bottom: 'var(--fxk-timeline-h)' }}
        >
          <header className="flex items-center justify-between gap-2 pl-4 pr-2 pt-3 pb-2">
            <h2 className="text-[13px] font-semibold text-foreground">{openSection.title}</h2>
            {onDetach && <button type="button" onClick={onDetach} title="Destacar painel" aria-label="Destacar painel" className="ml-auto w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/40"><PanelTopOpen className="w-4 h-4" /></button>}
            <button
              onClick={() => onSelect(null)}
              aria-label="Fechar painel"
              title="Fechar painel"
              className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </header>
          {openSection.items.length > 1 && (
            <div role="tablist" className="flex flex-wrap gap-1 px-3 pb-2 border-b border-border/20">
              {openSection.items.map(item => {
                const Icon = item.icon;
                const on = item.id === activePanel;
                return (
                  <button
                    key={item.id}
                    role="tab"
                    aria-selected={on}
                    onClick={() => onSelect(item.id)}
                    className={cn(
                      'flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors',
                      on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground bg-muted/25 hover:bg-muted/50',
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden">{children}</div>
        </section>
      )}
    </>
  );
}
