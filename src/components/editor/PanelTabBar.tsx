import { Route, Wind, FileText, Package, Cpu, DollarSign, Spline, Sliders, Settings2, Bug, Gauge, Lightbulb, Battery, Radio, Clock, Globe, ShieldCheck, Tag, Sparkles, Music, Download, StickyNote, Video, Box, ShoppingBag, Shield, Wand2, Eye, Warehouse, Link2, Users, FileBarChart, Volume2, Camera, Share2, Atom, History, Cloud, Zap, Navigation, FolderOpen, Activity, Map, Cog, MessageSquare, Factory, Film, Grid3x3, ArrowRightLeft, Radar, Timer, Crosshair, BookOpen, FlaskConical, BarChart3, Layers, CircuitBoard, Plane, Wrench, ScanLine, Orbit, MapPin, Waypoints, Cable, Play, ListMusic, FileSignature, Wallet, MonitorPlay, Target, Droplets } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useState, useCallback, useRef, useMemo } from 'react';
import { Search, Star } from 'lucide-react';

export type PanelId = 'library' | 'rotation' | 'comms' | 'script' | 'wind' | 'racks' | 'addressing' | 'waypoints' | 'effects' | 'properties' | 'positions' | 'pid' | 'dmx' | 'battery' | 'mavlink' | 'smpte' | 'maps' | 'diagnostic' | 'synesthesia' | 'firing' | 'labels' | 'video' | 'models' | 'safety' | 'scripting' | 'chains' | 'groups' | 'scene' | 'share' | 'particles' | 'versioning' | 'weather' | 'collisions' | 'trajectory' | 'templates' | 'telemetry' | 'flightlog' | 'marketplace' | 'sitelayout' | 'showsettings' | 'calibration' | 'livefiring' | 'fleet' | 'geofence' | 'showcontrol' | 'inspector' | 'lightprogram' | 'safetycheck' | 'takeoffgrid' | 'transitions' | 'lasercontrol' | 'usb' | 'showven' | 'generative' | 'showpreview' | 'mobilelink' | 'linkmonitor' | 'controllers' | 'fieldmap' | 'connections' | 'radio' | 'ma3' | 'sacnmonitor' | 'showcommander' | 'bluetooth' | 'nfc' | 'remotecontrol' | 'dmxoutput' | 'easyconnect' | 'qastudio' | 'fountains';

/**
 * The editor's panels in eight categories. The desktop rail and the mobile
 * menu both read this list, so a panel is filed in exactly one place.
 */
export const PANEL_SECTIONS: { title: string; icon: typeof Route; items: { id: PanelId; label: string; icon: typeof Route; shortcut?: string }[] }[] = [
  {
    title: 'Biblioteca',
    icon: BookOpen,
    items: [
      { id: 'library', label: 'Efeitos', icon: BookOpen, shortcut: 'C' },
    ],
  },
  {
    title: 'Posições',
    icon: MapPin,
    items: [
      { id: 'positions', label: 'Posições', icon: MapPin, shortcut: 'V' },
      { id: 'properties', label: 'Propriedades', icon: Settings2 },
      { id: 'rotation', label: 'Rotação', icon: Orbit },
      { id: 'groups', label: 'Grupos', icon: Users },
      { id: 'chains', label: 'Chains', icon: Link2 },
      { id: 'labels', label: 'Etiquetas', icon: StickyNote },
      { id: 'sitelayout', label: 'Layout do site', icon: Map },
      { id: 'waypoints', label: 'Waypoints', icon: Spline },
    ],
  },
  {
    title: 'Script',
    icon: Route,
    items: [
      { id: 'script', label: 'Script', icon: Route },
      { id: 'effects', label: 'Editor de efeito', icon: Sliders },
      { id: 'scripting', label: 'Ferramentas', icon: Wand2 },
      { id: 'calibration', label: 'Calibração VDL', icon: FlaskConical },
    ],
  },
  {
    title: 'Coreografia',
    icon: Sparkles,
    items: [
      { id: 'synesthesia', label: 'Sincronia de áudio', icon: Music },
      { id: 'templates', label: 'Templates', icon: FolderOpen },
      { id: 'trajectory', label: 'Trajetórias', icon: Navigation },
      { id: 'transitions', label: 'Transições', icon: ArrowRightLeft },
      { id: 'collisions', label: 'Colisões', icon: Crosshair },
      { id: 'fountains', label: 'Fontes', icon: Droplets },
      { id: 'lightprogram', label: 'Programa LED', icon: Lightbulb },
    ],
  },
  {
    title: 'Hardware',
    icon: Package,
    items: [
      { id: 'racks', label: 'Racks', icon: Package, shortcut: 'Z' },
      { id: 'addressing', label: 'Endereçamento', icon: Cpu, shortcut: 'P' },
      { id: 'showven', label: 'Showven™', icon: Sparkles },
      { id: 'comms', label: 'Comunicação', icon: Radio },
    ],
  },
  {
    title: 'Cena',
    icon: Globe,
    items: [
      { id: 'scene', label: 'Cena', icon: Cog },
      { id: 'wind', label: 'Vento e câmera', icon: Wind },
      { id: 'maps', label: 'Mapa', icon: Globe },
      { id: 'weather', label: 'Clima', icon: Cloud },
      { id: 'particles', label: 'Partículas', icon: Atom },
    ],
  },
  {
    title: 'Exportar',
    icon: Download,
    items: [
      { id: 'firing', label: 'Disparo', icon: Download },
      { id: 'showpreview', label: 'Prévia', icon: MonitorPlay },
      { id: 'video', label: 'Vídeo', icon: Video },
      { id: 'share', label: 'Compartilhar', icon: Share2 },
      { id: 'models', label: 'Modelos 3D', icon: Box },
    ],
  },
  {
    title: 'Ajustes',
    icon: Settings2,
    items: [
      { id: 'showsettings', label: 'Show', icon: Settings2 },
      { id: 'versioning', label: 'Versões', icon: History },
    ],
  },
];

/** The category a panel is filed under. */
export function sectionOf(id: PanelId | null): (typeof PANEL_SECTIONS)[number] | undefined {
  return id ? PANEL_SECTIONS.find(s => s.items.some(i => i.id === id)) : undefined;
}

interface PanelTabBarProps {
  activePanel: PanelId | null;
  onTogglePanel: (id: PanelId) => void;
}

export default function PanelTabBar({ activePanel, onTogglePanel }: PanelTabBarProps) {
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);
  const [mouseY, setMouseY] = useState<number | null>(null);
  const buttonRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [favorites, setFavorites] = useState<PanelId[]>(() => {
    try { return JSON.parse(localStorage.getItem('fxk-panel-favorites') || '[]'); } catch { return []; }
  });

  const toggleFavorite = useCallback((id: PanelId) => {
    setFavorites(prev => {
      const next = prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id];
      localStorage.setItem('fxk-panel-favorites', JSON.stringify(next));
      return next;
    });
  }, []);

  const allItems = useMemo(() => PANEL_SECTIONS.flatMap(s => s.items), []);
  const favoriteItems = useMemo(() => allItems.filter(i => favorites.includes(i.id)), [allItems, favorites]);

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return PANEL_SECTIONS;
    const q = searchQuery.toLowerCase();
    return PANEL_SECTIONS.map(s => ({
      ...s,
      items: s.items.filter(i => i.label.toLowerCase().includes(q) || i.id.toLowerCase().includes(q)),
    })).filter(s => s.items.length > 0);
  }, [searchQuery]);

  const toggleSection = (title: string) => {
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setMouseY(e.clientY - rect.top);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setMouseY(null);
  }, []);

  let globalIdx = 0;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="w-[52px] flex-shrink-0 border-l border-border/10 flex flex-col" style={{ background: 'hsl(var(--card))' }}>
        {/* Search toggle */}
        <div className="flex items-center justify-center py-1.5 border-b border-border/8">
          <button
            onClick={() => setSearchOpen(!searchOpen)}
            className={cn("w-8 h-8 flex items-center justify-center rounded-lg transition-colors", searchOpen ? "bg-primary/12 text-primary" : "text-muted-foreground/40 hover:text-muted-foreground/70")}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>
        {searchOpen && (
          <div className="px-1.5 py-1.5 border-b border-border/8">
            <input
              type="text"
              placeholder="..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              autoFocus
              className="w-full h-7 px-1.5 text-[9px] rounded-lg bg-surface-0/60 border border-border/20 text-foreground placeholder:text-muted-foreground/30 outline-none focus:border-primary/30"
            />
          </div>
        )}

        {/* Favorites */}
        {favoriteItems.length > 0 && !searchQuery && (
          <div className="flex flex-col items-center gap-[2px] py-1.5 border-b border-primary/10">
            {favoriteItems.map(({ id, label, icon: Icon }) => (
              <Tooltip key={id}>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => onTogglePanel(id)}
                    className={cn(
                      "w-9 h-9 flex items-center justify-center rounded-xl relative transition-colors duration-150",
                      activePanel === id
                        ? "bg-primary/12 text-primary shadow-[0_0_12px_hsl(var(--primary)/0.15)]"
                        : "text-[hsl(var(--fxk-gold))] hover:text-foreground hover:bg-surface-1/40"
                    )}
                  >
                    {activePanel === id && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-4 bg-primary rounded-r" />}
                    <Icon className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left" className="text-[11px] font-semibold bg-popover border-border/15 rounded-xl px-3 py-1.5">
                  ★ {label}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        )}

        <ScrollArea className="flex-1">
          <div
            ref={containerRef}
            className="flex flex-col items-center py-2 gap-0"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
          >
            {filteredSections.map((section, si) => {
              const isCollapsed = collapsedSections.has(section.title);
              const hasActive = section.items.some(i => i.id === activePanel);
              const SectionIcon = section.icon;

              return (
                <div key={section.title} className="w-full">
                  {/* Section header */}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => toggleSection(section.title)}
                        className={cn(
                          "w-full flex items-center justify-center py-2.5 transition-all relative group",
                          hasActive
                            ? "text-primary"
                            : "text-muted-foreground/40 hover:text-muted-foreground/70"
                        )}
                      >
                        {hasActive && (
                          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-primary rounded-r shadow-[0_0_6px_hsl(var(--primary)/0.4)]" />
                        )}
                        <div className="flex flex-col items-center gap-0.5">
                          <SectionIcon className="w-3.5 h-3.5 transition-transform group-hover:scale-110" />
                          <span className="text-[7px] font-bold tracking-[0.12em] uppercase leading-none opacity-60 font-display">{section.title}</span>
                        </div>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="left" className="text-[11px] font-semibold bg-popover border-border/20 rounded-xl px-3 py-1.5">
                      {section.title}
                    </TooltipContent>
                  </Tooltip>

                  {/* Section items with dock magnification */}
                  {!isCollapsed && (
                    <div className="flex flex-col items-center gap-[2px] pb-1.5">
                      {section.items.map(({ id, label, icon: Icon, shortcut }) => {
                        const isActive = activePanel === id;
                        const currentIdx = globalIdx++;
                        const capturedIdx = currentIdx;

                        // Calculate scale from mouse position
                        const btn = buttonRefs.current[capturedIdx];
                        let scale = 1;
                        if (mouseY !== null && btn && containerRef.current) {
                          const containerRect = containerRef.current.getBoundingClientRect();
                          const btnRect = btn.getBoundingClientRect();
                          const btnCenter = btnRect.top + btnRect.height / 2 - containerRect.top;
                          const distance = Math.abs(mouseY - btnCenter);
                          const maxDist = 55;
                          if (distance < maxDist) {
                            const t = 1 - distance / maxDist;
                            scale = 1 + 0.35 * (Math.cos((1 - t) * Math.PI) + 1) / 2;
                          }
                        }

                        return (
                          <Tooltip key={id}>
                            <TooltipTrigger asChild>
                              <button
                                ref={el => {
                                  buttonRefs.current[capturedIdx] = el;
                                }}
                                onClick={() => onTogglePanel(id)}
                                style={{
                                  transform: `scale(${scale})`,
                                  transition: 'transform 0.12s cubic-bezier(0.25, 0.1, 0.25, 1)',
                                  zIndex: scale > 1.1 ? 10 : 1,
                                }}
                                className={cn(
                                  "w-9 h-9 flex items-center justify-center rounded-xl relative transition-colors duration-150",
                                  isActive
                                    ? "bg-primary/12 text-primary shadow-[0_0_12px_hsl(var(--primary)/0.15)]"
                                    : "text-muted-foreground/45 hover:text-foreground hover:bg-surface-1/40"
                                )}
                              >
                                {isActive && (
                                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-4 bg-primary rounded-r" />
                                )}
                                <Icon className="w-4 h-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="left" className="text-[11px] font-semibold bg-popover border-border/15 rounded-xl px-3 py-1.5" sideOffset={scale > 1.1 ? 10 : 6}>
                              <div className="flex items-center gap-2">
                                <span>{label}{shortcut ? ` (${shortcut})` : ''}</span>
                                <button
                                  onClick={(e) => { e.stopPropagation(); toggleFavorite(id); }}
                                  className={cn("w-3 h-3 transition-colors", favorites.includes(id) ? "text-[hsl(var(--fxk-gold))]" : "text-muted-foreground/30 hover:text-[hsl(var(--fxk-gold))]")}
                                >
                                  <Star className="w-3 h-3" fill={favorites.includes(id) ? 'currentColor' : 'none'} />
                                </button>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        );
                      })}
                    </div>
                  )}

                  {/* Divider */}
                  {si < filteredSections.length - 1 && (
                    <div className="mx-3 border-t border-border/8 my-1.5" />
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </div>
    </TooltipProvider>
  );
}
