import React, { lazy, Suspense, useState, useCallback, useEffect, useMemo, useRef, Component, type ReactNode, type ErrorInfo } from 'react';
import { commandBus } from '@/core/command/CommandBus';
import { useSearchParams } from 'react-router-dom';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoKeyboard } from '@/hooks/useUndoKeyboard';
import { useIsMobile } from '@/hooks/use-mobile';
import { useEditorKeyboardShortcuts } from '@/hooks/useEditorKeyboardShortcuts';
import { useViewportDrop } from '@/hooks/useViewportDrop';
import { Upload, ChevronDown } from 'lucide-react';
import { useDisplayStore } from '@/store/useDisplayStore';
import { PANEL_SECTIONS, type PanelId } from '@/components/editor/PanelTabBar';
import EditorSideRail, { RAIL_WIDTH, SIDE_PANEL_WIDTH } from '@/components/editor/EditorSideRail';
import WorkspaceWindow from '@/components/editor/WorkspaceWindow';
import { isWorkspacePanel, readWorkspacePanels, type WorkspacePanel } from '@/lib/viewport/workspaceLayout';
import { type MobileTab } from '@/components/editor/MobileTabBar';

// ── Critical-path (static): shell chrome loaded immediately ──
import Toolbar from '@/components/editor/Toolbar';
import CrashRecoveryBanner from '@/components/editor/CrashRecoveryBanner';
import SafetyQuarantineBanner from '@/components/editor/SafetyQuarantineBanner';
import BoxSelectOverlay from '@/components/editor/BoxSelectOverlay';
import RadialMenu from '@/components/editor/RadialMenu';
import EngineProvider from '@/orchestration/EngineProvider';
import LiveCard from '@/components/editor/LiveCard';

// ── Lazy helper — one-liner for 80+ panels ──
const lz = (loader: () => Promise<{ default: React.ComponentType<any> }>) => lazy(loader);

// ── Verification ──


// ── Phase screens ──
const CinematicIntro = lz(() => import('@/components/editor/CinematicIntro'));
const SplashScreen = lz(() => import('@/components/editor/SplashScreen'));

// ── Core editor components (loaded on first interaction) ──
const Timeline = lz(() => import('@/components/editor/Timeline'));
const EffectLibrary = lz(() => import('@/components/editor/EffectLibrary'));
const PropertiesPanel = lz(() => import('@/components/editor/PropertiesPanel'));
const GeoLocationSetup = lz(() => import('@/components/editor/GeoLocationSetup'));
const ViewportTransitionOverlay = lz(() => import('@/components/editor/ViewportTransitionOverlay'));

const SmartScriptAssistant = lz(() => import('@/components/editor/SmartScriptAssistant'));
const ShortcutsOverlay = lz(() => import('@/components/editor/PopupEditors').then(m => ({ default: m.ShortcutsOverlay })));

// ── Mobile shell ──
const MobileTabBar = lz(() => import('@/components/editor/MobileTabBar'));
const MobileFloatingPanel = lz(() => import('@/components/editor/MobileFloatingPanel'));
const UnifiedPanelMenu = lz(() => import('@/components/editor/UnifiedPanelMenu'));
const MobileHUD = lz(() => import('@/components/editor/MobileHUD'));
const MobileQuickActions = lz(() => import('@/components/editor/MobileQuickActions'));
const LiveModeOverlay = lz(() => import('@/components/editor/LiveModeOverlay'));
const MobileConsoleFullscreen = lz(() => import('@/components/editor/MobileConsoleFullscreen'));
const MobileWelcomeScreen = lz(() => import('@/components/editor/MobileWelcomeScreen'));
const ShowStarterGuide = lz(() => import('@/components/editor/ShowStarterGuide'));
const AddPositionWizardHost = lz(() => import('@/components/editor/AddPositionWizardHost'));

// ── All panels — loaded on-demand only when opened ──
const PositionWindow = lz(() => import('@/components/editor/PositionWindow'));
const FountainPanel = lz(() => import('@/components/editor/FountainPanel'));
const ScriptWindow = lz(() => import('@/components/editor/ScriptWindow'));
const EffectEditor = lz(() => import('@/components/editor/EffectEditor'));
const WindCameraPanel = lz(() => import('@/components/editor/WindCameraPanel'));
const RackManager = lz(() => import('@/components/editor/RackManager'));
const AddressingPanel = lz(() => import('@/components/editor/AddressingPanel'));
const WaypointEditor = lz(() => import('@/components/editor/WaypointEditor'));
const PIDPanel = lz(() => import('@/components/editor/PIDPanel'));
const DMXPanel = lz(() => import('@/components/editor/dmx/DMXPanel'));
const BatteryPanel = lz(() => import('@/components/editor/BatteryPanel'));
const MAVLinkPanel = lz(() => import('@/components/editor/MAVLinkPanel'));
const SMPTEPanel = lz(() => import('@/components/editor/SMPTEPanel'));
const GoogleMapsPanel = lz(() => import('@/components/editor/GoogleMapsPanel'));
const DiagnosticPanel = lz(() => import('@/components/editor/DiagnosticPanel'));
const QAStudioPanel = lz(() => import('@/components/editor/QAStudioPanel'));
const SynesthesiaPanel = lz(() => import('@/components/editor/SynesthesiaPanel'));
const FiringExportPanel = lz(() => import('@/components/editor/FiringExportPanel'));
const LabelsPanel = lz(() => import('@/components/editor/LabelsPanel'));
const VideoRecorderPanel = lz(() => import('@/components/editor/VideoRecorderPanel'));
const ModelImportPanel = lz(() => import('@/components/editor/ModelImportPanel'));
const SafetyPanel = lz(() => import('@/components/editor/SafetyPanel'));
const ScriptingToolsPanel = lz(() => import('@/components/editor/ScriptingToolsPanel'));
const ChainEditorPanel = lz(() => import('@/components/editor/ChainEditorPanel'));
const PositionGroupsPanel = lz(() => import('@/components/editor/PositionGroupsPanel'));
const SceneEditorPanel = lz(() => import('@/components/editor/SceneEditorPanel'));
const ShowSharePanel = lz(() => import('@/components/editor/ShowSharePanel'));
const ParticleEditorPanel = lz(() => import('@/components/editor/ParticleEditorPanel'));
const VersioningPanel = lz(() => import('@/components/editor/VersioningPanel'));
const WeatherPanel = lz(() => import('@/components/editor/WeatherPanel'));
const CollisionPanel = lz(() => import('@/components/editor/CollisionPanel'));
const TrajectoryOptimizerPanel = lz(() => import('@/components/editor/TrajectoryOptimizerPanel'));
const ShowTemplatesPanel = lz(() => import('@/components/editor/ShowTemplatesPanel'));
const TelemetryDashboard = lz(() => import('@/components/editor/TelemetryDashboard'));
const FlightLogPanel = lz(() => import('@/components/editor/FlightLogPanel'));
const TemplateMarketplace = lz(() => import('@/components/editor/TemplateMarketplace'));
const SiteLayoutPanel = lz(() => import('@/components/editor/SiteLayoutPanel'));
const ShowSettingsPanel = lz(() => import('@/components/editor/ShowSettingsPanel'));
const ManufacturerCalibrationPanel = lz(() => import('@/components/editor/ManufacturerCalibrationPanel'));
const LiveFiringPanel = lz(() => import('@/components/editor/LiveFiringPanel'));
const FleetManagementPanel = lz(() => import('@/components/editor/FleetManagementPanel'));
const GeofencePanel = lz(() => import('@/components/editor/GeofencePanel'));

const ShowInspectorPanel = lz(() => import('@/components/editor/ShowInspectorPanel'));
const LightProgramPanel = lz(() => import('@/components/editor/LightProgramPanel'));
const FlightCheckTab = lz(() => import('@/components/editor/safety/FlightCheckTab'));
const TakeoffGridPanel = lz(() => import('@/components/editor/TakeoffGridPanel'));
const TransitionPlannerPanel = lz(() => import('@/components/editor/TransitionPlannerPanel'));
const LaserControlPanel = lz(() => import('@/components/editor/LaserControlPanel'));
const UnifiedConnectPanel = lz(() => import('@/components/editor/connect/UnifiedConnectPanel'));
const RotationPanel = lz(() => import('@/components/editor/RotationDock').then(m => ({ default: m.RotationDockBody })));
const CommsPanel = lz(() => import('@/components/editor/CommsDock').then(m => ({ default: m.CommsDockBody })));
const ShowvenEquipmentPanel = lz(() => import('@/components/editor/ShowvenEquipmentPanel'));
const GenerativeEffectsPanel = lz(() => import('@/components/editor/GenerativeEffectsPanel'));
const ShowPreviewPanel = lz(() => import('@/components/editor/ShowPreviewPanel'));
const MobileLinkPanel = lz(() => import('@/components/editor/MobileLinkPanel'));
const MobileLinkMonitor = lz(() => import('@/components/editor/MobileLinkMonitor'));
const VirtualControllerHub = lz(() => import('@/components/editor/VirtualControllerHub'));
const FieldMap2D = lz(() => import('@/components/editor/FieldMap2D'));
const ShowCommanderPanel = lz(() => import('@/components/editor/ShowCommanderPanel'));
const BluetoothPanel = lz(() => import('@/components/editor/BluetoothPanel'));
const NFCPairPanel = lz(() => import('@/components/editor/NFCPairPanel'));
const DMXOutputPanel = lz(() => import('@/components/editor/dmx/DMXOutputPanel'));
const RemoteControlPanel = lz(() => import('@/components/editor/RemoteControlPanel'));
const ConnectionManagerPanel = lz(() => import('@/components/editor/ConnectionManagerPanel'));
const RadioControlPanel = lz(() => import('@/components/editor/RadioControlPanel'));
const MA3ControlPanel = lz(() => import('@/components/editor/MA3ControlPanel'));
const SACNMonitorPanel = lz(() => import('@/components/editor/SACNMonitorPanel'));

const SkyCanvas = lazy(() =>
  import('@/components/editor/SkyCanvas').catch((err) => {
    console.error('[FXK] SkyCanvas chunk failed:', err);
    const Fallback = () => (
      <div className="w-full h-full flex flex-col items-center justify-center bg-background gap-3 p-8 text-center">
        <p className="text-sm font-semibold text-foreground">3D Engine Unavailable</p>
        <p className="text-xs text-muted-foreground">Could not load the renderer module.</p>
        <button className="text-xs text-primary underline" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
    return { default: Fallback };
  })
);

class CanvasErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('[FXK] Canvas failed to load:', error.message);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-background gap-3 p-8 text-center">
          <p className="text-sm font-semibold text-foreground">Falha na prévia 3D</p>
          <p className="text-xs text-muted-foreground">Não foi possível exibir a cena. Tente reabrir a prévia.</p>
          <button className="text-xs text-primary underline" onClick={() => this.setState({ hasError: false })}>Reabrir prévia 3D</button>
        </div>
      );
    }
    return this.props.children;
  }
}

const panelLabels = new Map(PANEL_SECTIONS.flatMap(section => section.items.map(item => [item.id, item.label] as const)));

function PanelLoader() {
  return (
    <div className="w-full h-32 flex items-center justify-center" role="status">
      <span className="sr-only">Carregando painel…</span>
      <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function CanvasLoader() {
  return (
    <div className="w-full h-full flex items-center justify-center bg-background">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-muted-foreground font-mono">Loading 3D Engine...</p>
      </div>
    </div>
  );
}

// Drop extensions and logic moved to useViewportDrop hook



/* ══ Drop overlay isolado — mantém o estado de drag fora do shell (zero re-render global) ══ */
function DragDropOverlay() {
  const [isDragOver, setIsDragOver] = useState(false);
  const { onDragOver, onDragLeave, onDrop } = useViewportDrop(setIsDragOver);

  useEffect(() => {
    const over = (e: DragEvent) => onDragOver(e as any);
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setIsDragOver(false);
      else onDragLeave({ ...(e as any), currentTarget: document.body } as any);
    };
    const drop = (e: DragEvent) => onDrop(e as any);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [onDragOver, onDragLeave, onDrop]);

  if (!isDragOver) return null;

  return (
    <div className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center bg-primary/5 border-2 border-dashed border-primary/30 backdrop-blur-[2px]">
      <div className="flex flex-col items-center gap-2 text-primary">
        <Upload className="h-10 w-10 animate-bounce" />
        <p className="text-sm font-semibold">Solte o arquivo para importar</p>
      </div>
    </div>
  );
}


/* ══════════════════════════════════════════════════════════════════
   INDEX — Immersive Full-Viewport Layout
   ══════════════════════════════════════════════════════════════════ */
function Index() {
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activePanel, setActivePanel] = useState<PanelId | null>(null);
  const [floatingPanels, setFloatingPanels] = useState<WorkspacePanel[]>(readWorkspacePanels);
  useEffect(() => {
    try { localStorage.setItem('fxk-workspace-panels-v1', JSON.stringify(floatingPanels)); } catch {}
  }, [floatingPanels]);
  const detachPanel = (id: PanelId) => {
    if (!isWorkspacePanel(id)) return;
    setFloatingPanels(prev => prev.includes(id) ? prev : [...prev, id]);
    setActivePanel(null);
  };
  const closeFloating = (id: WorkspacePanel) => {
    setFloatingPanels(prev => prev.filter(p => p !== id));
    setActivePanel(prev => prev === id ? null : prev);
  };
  const dockPanel = (id: WorkspacePanel) => {
    setFloatingPanels(prev => prev.filter(p => p !== id));
    setActivePanel(id);
  };
  const focusFloating = (id: WorkspacePanel) => setFloatingPanels(prev => prev[prev.length - 1] === id ? prev : [...prev.filter(p => p !== id), id]);
  const [appPhase, setAppPhase] = useState<'cinematic' | 'splash' | 'editor'>('editor');
  const [showGeoSetup, setShowGeoSetup] = useState(false);
  const [showPositionEditor, setShowPositionEditor] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab | null>(null);
  const [smartScriptOpen, setSmartScriptOpen] = useState(false);
  const [mobilePanelHeight, setMobilePanelHeight] = useState<'collapsed' | 'half' | 'full'>('collapsed');
  const [remoteMode, setRemoteMode] = useState<'cloud' | 'wifi-auto'>('cloud');
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);
  const [viewportMaximized, setViewportMaximized] = useState(false);
  const [showMobileWelcome, setShowMobileWelcome] = useState(() => {
    if (!isMobile) return false;
    try { return localStorage.getItem('fxk-mobile-location-set') !== '1'; } catch { return true; }
  });
  const selectedPositionId = useProjectStore(s => s.selectedPositionId);
  const operationMode = useDisplayStore(s => s.operationMode);
  const nightMode = useDisplayStore(s => s.nightMode);
  useUndoKeyboard();

  // Wire CommandBus → local UI state
  useEffect(() => {
    const unsubs = [
      commandBus.on('OPEN_PANEL', (cmd) => {
        if (cmd.type === 'OPEN_PANEL') setActivePanel(cmd.panel as PanelId);
      }),
      commandBus.on('CLOSE_PANEL', () => setActivePanel(null)),
    ];
    return () => unsubs.forEach(u => u());
  }, []);

  // Apply night-mode class to root element
  useEffect(() => {
    document.documentElement.classList.toggle('night-mode', nightMode);
    return () => document.documentElement.classList.remove('night-mode');
  }, [nightMode]);

  const openPositionsPanel = useCallback(() => setActivePanel('positions' as PanelId), []);

  // Keyboard shortcuts (extracted to hook)
  useEditorKeyboardShortcuts({
    selectedPositionId, activePanel, viewportMaximized,
    setShowPositionEditor, setShowShortcuts, setSmartScriptOpen, setViewportMaximized,
    onOpenPositionEditor: openPositionsPanel,
  });

  // Deep-link: auto-open panel from ?panel= query param
  useEffect(() => {
    const panelParam = searchParams.get('panel');
    const modeParam = searchParams.get('mode');
    if (panelParam) {
      setActivePanel(panelParam as PanelId);
      if (modeParam === 'wifi') setRemoteMode('wifi-auto');
      else if (modeParam === 'cloud') setRemoteMode('cloud');
      setSearchParams({}, { replace: true });
      setAppPhase('editor');
      if (window.innerWidth < 768) {
        setMobileTab(null);
        setMobilePanelHeight('full');
      }
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const dblClickHandler = () => setShowPositionEditor(true);
    window.addEventListener('position-double-click', dblClickHandler);
    return () => window.removeEventListener('position-double-click', dblClickHandler);
  }, []);

  const handleTogglePanel = useCallback((id: PanelId) => {
    setActivePanel(prev => (prev === id ? null : id));
  }, []);

  // Heights the toolbar and the timeline take, for every part of the layout
  // (and the assistant button outside it) to read.
  // The top bar grows when a banner (quarantine, crash recovery) shows.
  const [topBarH, setTopBarH] = useState(56);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = topBarRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTopBarH(Math.round(el.getBoundingClientRect().height) || 56));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const layoutVars = useMemo(() => ({
    '--fxk-top-h': `${topBarH}px`,
    '--fxk-timeline-h': viewportMaximized ? '0px' : timelineCollapsed ? '32px' : '25vh',
  }) as React.CSSProperties, [viewportMaximized, timelineCollapsed, topBarH]);
  useEffect(() => {
    if (isMobile) return;
    const root = document.documentElement.style;
    root.setProperty('--fxk-timeline-h', String(layoutVars['--fxk-timeline-h' as keyof React.CSSProperties]));
    return () => { root.removeProperty('--fxk-timeline-h'); };
  }, [isMobile, layoutVars]);

  const handleLocationSelected = useCallback((location: { name: string; lat: number; lng: number }) => {
    useProjectStore.getState().setGpsOrigin({ lat: location.lat, lng: location.lng, heading: 0, altitude: 0 });
    useDisplayStore.getState().setBoxSelectActive(false);
    setAppPhase('editor');
    setShowGeoSetup(false);
  }, []);

  useEffect(() => {
    const handler = () => setShowGeoSetup(true);
    window.addEventListener('open-geo-setup', handler);
    return () => window.removeEventListener('open-geo-setup', handler);
  }, []);

  const handleMobileOpenPanel = useCallback((id: PanelId) => {
    setActivePanel(id);
    setMobileTab(null);
    setMobilePanelHeight(id === 'effects' ? 'full' : 'half');
  }, []);

  if (appPhase === 'cinematic') return <Suspense fallback={<CanvasLoader />}><CinematicIntro onComplete={() => setAppPhase('splash')} /></Suspense>;
  if (appPhase === 'splash') return <Suspense fallback={<CanvasLoader />}><SplashScreen onStart={() => setAppPhase('editor')} showVideoBackground /></Suspense>;

  const renderPanelContent = () => {
    if (!activePanel) return null;
    return (
      <>
        {activePanel === 'library' && <EffectLibrary />}
        {activePanel === 'rotation' && <div className="p-3"><RotationPanel /></div>}
        {activePanel === 'comms' && <div className="p-3"><CommsPanel /></div>}
        {activePanel === 'positions' && <PositionWindow onClose={() => setActivePanel(null)} />}
        {activePanel === 'properties' && <PropertiesPanel />}
        {activePanel === 'fountains' && <FountainPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'script' && <ScriptWindow />}
        {activePanel === 'waypoints' && <WaypointEditor onClose={() => setActivePanel(null)} />}
        {activePanel === 'effects' && <EffectEditor onClose={() => setActivePanel(null)} />}
        {activePanel === 'wind' && <WindCameraPanel />}
        {activePanel === 'racks' && <RackManager onClose={() => setActivePanel(null)} />}
        {activePanel === 'addressing' && <AddressingPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'pid' && <PIDPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'dmx' && <DMXPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'battery' && <BatteryPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'mavlink' && <MAVLinkPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'smpte' && <SMPTEPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'maps' && <GoogleMapsPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'diagnostic' && <DiagnosticPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'synesthesia' && <SynesthesiaPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'firing' && <FiringExportPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'labels' && <LabelsPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'video' && <VideoRecorderPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'models' && <ModelImportPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'safety' && <SafetyPanel />}
        {activePanel === 'scripting' && <ScriptingToolsPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'chains' && <ChainEditorPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'groups' && <PositionGroupsPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'scene' && <SceneEditorPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'share' && <ShowSharePanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'particles' && <ParticleEditorPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'versioning' && <VersioningPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'weather' && <WeatherPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'collisions' && <CollisionPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'trajectory' && <TrajectoryOptimizerPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'templates' && <ShowTemplatesPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'telemetry' && <TelemetryDashboard onClose={() => setActivePanel(null)} />}
        {activePanel === 'flightlog' && <FlightLogPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'marketplace' && <TemplateMarketplace onClose={() => setActivePanel(null)} />}
        {activePanel === 'sitelayout' && <SiteLayoutPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'showsettings' && <ShowSettingsPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'calibration' && <ManufacturerCalibrationPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'livefiring' && <LiveFiringPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'fleet' && <FleetManagementPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'geofence' && <GeofencePanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'showcontrol' && <ShowCommanderPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'inspector' && <ShowInspectorPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'lightprogram' && <LightProgramPanel />}
        {activePanel === 'safetycheck' && <FlightCheckTab />}
        {activePanel === 'takeoffgrid' && <TakeoffGridPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'transitions' && <TransitionPlannerPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'lasercontrol' && <LaserControlPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'usb' && <UnifiedConnectPanel initialTab="usb" onClose={() => setActivePanel(null)} />}
        {activePanel === 'showven' && <ShowvenEquipmentPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'generative' && <GenerativeEffectsPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'showpreview' && <ShowPreviewPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'mobilelink' && <MobileLinkPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'linkmonitor' && <MobileLinkMonitor onClose={() => setActivePanel(null)} />}
        {activePanel === 'showcommander' && <ShowCommanderPanel onClose={() => setActivePanel(null)} onOpenPanel={(id) => setActivePanel(id as PanelId)} />}
        {activePanel === 'bluetooth' && <BluetoothPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'nfc' && <NFCPairPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'dmxoutput' && <DMXOutputPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'remotecontrol' && <RemoteControlPanel onClose={() => setActivePanel(null)} initialMode={remoteMode} />}
        {activePanel === 'controllers' && <VirtualControllerHub onClose={() => setActivePanel(null)} />}
        {activePanel === 'fieldmap' && <FieldMap2D onClose={() => setActivePanel(null)} />}
        {activePanel === 'connections' && <ConnectionManagerPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'radio' && <RadioControlPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'ma3' && <MA3ControlPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'sacnmonitor' && <SACNMonitorPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'easyconnect' && <UnifiedConnectPanel initialTab="discover" onClose={() => setActivePanel(null)} />}
        {activePanel === 'qastudio' && <QAStudioPanel onClose={() => setActivePanel(null)} />}
      </>
    );
  };

  // Console panels that open fullscreen landscape on mobile
  const CONSOLE_PANELS = new Set<PanelId>([
    'livefiring', 'controllers', 'dmx', 'showcommander', 'showcontrol',
    'dmxoutput', 'ma3', 'sacnmonitor', 'radio', 'remotecontrol',
    'fleet', 'telemetry', 'diagnostic', 'fieldmap',
  ]);

  const isConsolePanel = activePanel && CONSOLE_PANELS.has(activePanel);

  // ═══ MOBILE LAYOUT ═══
  if (isMobile) {
    const handleDismissPanel = () => { setMobileTab(null); setMobilePanelHeight('collapsed'); };
    if (operationMode === 'live') {
    return (
       <div className="absolute inset-0 w-full h-full overflow-hidden bg-background">
        <div className="absolute inset-0 w-full h-full br2049-atmosphere">
          <CanvasErrorBoundary><Suspense fallback={<CanvasLoader />}><SkyCanvas /></Suspense></CanvasErrorBoundary>
        </div>
        <LiveModeOverlay />
      </div>
      );
    }
    return (
    <div className="absolute inset-0 w-full h-full overflow-hidden bg-background">
        <div className="absolute inset-0 w-full h-full">
          <CanvasErrorBoundary><Suspense fallback={<CanvasLoader />}><SkyCanvas /></Suspense></CanvasErrorBoundary>
          <BoxSelectOverlay />
        </div>

        {/* Welcome screen overlay */}
        {showMobileWelcome && (
          <Suspense fallback={null}>
            <MobileWelcomeScreen onComplete={(mode) => {
              setShowMobileWelcome(false);
              if (mode === 'search') setShowGeoSetup(true);
            }} />
          </Suspense>
        )}

        {!showMobileWelcome && (
          <>
            <Suspense fallback={null}>
              <ShowStarterGuide compact />
            </Suspense>
            <MobileHUD />
            <MobileQuickActions panelOpen={mobilePanelHeight !== 'collapsed'} />
          </>
        )}

        <MobileFloatingPanel activeTab={mobileTab} height={mobilePanelHeight} onHeightChange={setMobilePanelHeight} onDismiss={handleDismissPanel} title={mobileTab === 'timeline' ? 'Linha do tempo' : mobileTab === 'assets' ? 'Biblioteca de efeitos' : mobileTab === 'properties' ? 'Propriedades' : mobileTab === 'more' ? 'Menu' : activePanel ? panelLabels.get(activePanel) : undefined}>
          {mobileTab === 'timeline' && <Timeline />}
          {mobileTab === 'assets' && <EffectLibrary />}
          {mobileTab === 'properties' && <PropertiesPanel />}
          {mobileTab === 'more' && <UnifiedPanelMenu activePanel={activePanel} onSelectPanel={(id) => { handleMobileOpenPanel(id); setMobileTab(null); setMobilePanelHeight('full'); }} variant="sheet" onDismiss={handleDismissPanel} />}
        </MobileFloatingPanel>

        {/* Regular panels in floating sheet */}
        {activePanel && !isConsolePanel && mobileTab === null && mobilePanelHeight !== 'collapsed' && (
          <MobileFloatingPanel activeTab={'more' as MobileTab} height={mobilePanelHeight} onHeightChange={setMobilePanelHeight} onDismiss={handleDismissPanel} title={panelLabels.get(activePanel) ?? activePanel}>
            <Suspense fallback={<PanelLoader />}>{renderPanelContent()}</Suspense>
          </MobileFloatingPanel>
        )}

        {/* Console panels open fullscreen landscape */}
        {isConsolePanel && (
          <MobileConsoleFullscreen
            title={panelLabels.get(activePanel) ?? activePanel}
            onClose={() => { setActivePanel(null); setMobilePanelHeight('collapsed'); }}
          >
            <Suspense fallback={<PanelLoader />}>{renderPanelContent()}</Suspense>
          </MobileConsoleFullscreen>
        )}

        {/* Geo setup (mobile-adapted fullscreen) */}
        {showGeoSetup && <GeoLocationSetup onClose={() => setShowGeoSetup(false)} />}

        {!showMobileWelcome && (
          <MobileTabBar activeTab={mobileTab} onTabChange={setMobileTab} onOpenPanel={(id) => handleTogglePanel(id as PanelId)} panelHeight={mobilePanelHeight} onPanelHeightChange={setMobilePanelHeight} />
        )}
      </div>
    );
  }

  // ═══ DESKTOP LAYOUT ═══
  // Toolbar on top, the menu rail (and its panel) on the left, the timeline at
  // the bottom; the 3D viewport takes exactly the space left, so no menu or
  // panel ever sits on top of the scene.
  const dockedPanel = activePanel && isWorkspacePanel(activePanel) && floatingPanels.includes(activePanel) && operationMode !== 'live' ? null : activePanel;
  const viewportLeft = viewportMaximized ? 0 : RAIL_WIDTH + (dockedPanel ? SIDE_PANEL_WIDTH : 0);
  return (
    <div className="absolute inset-0 overflow-hidden bg-background" style={layoutVars}>
      <h1 className="sr-only">Editor 3D de shows profissionais de pirotecnia e drones — FX KONTROL</h1>
      <EngineProvider />
      {/* ─── 3D viewport: the free area ────────────── */}
      <div
        className="absolute z-0 br2049-atmosphere"
        style={{ position: 'absolute', top: 'var(--fxk-top-h)', left: viewportLeft, right: 0, bottom: 'var(--fxk-timeline-h)' }}
        data-viewport-safe-area
      >
        <CanvasErrorBoundary>
          <Suspense fallback={<CanvasLoader />}>
            <SkyCanvas />
          </Suspense>
        </CanvasErrorBoundary>
        <BoxSelectOverlay />
        <Suspense fallback={null}>
          <ShowStarterGuide />
          <AddPositionWizardHost />
        </Suspense>
        <DragDropOverlay />
      </div>

      {/* ─── Top bar ─────────────────────────────── */}
      <div ref={topBarRef} className="absolute top-0 left-0 right-0 z-50">
        <SafetyQuarantineBanner />
        <CrashRecoveryBanner />
        <Toolbar onOpenPanel={(id) => setActivePanel(id === 'effects' ? 'library' : id as PanelId)} isMaximized={viewportMaximized} onToggleMaximize={() => setViewportMaximized(v => !v)} />
      </div>

      {/* ─── Menu rail + side panel ──────────────── */}
      {!viewportMaximized && (
        <EditorSideRail activePanel={dockedPanel} onSelect={id => {
          if (id && isWorkspacePanel(id) && floatingPanels.includes(id) && operationMode !== 'live') { focusFloating(id); setActivePanel(null); }
          else setActivePanel(id);
        }} onDetach={dockedPanel && isWorkspacePanel(dockedPanel) && operationMode !== 'live' ? () => detachPanel(dockedPanel) : undefined}>
          <Suspense fallback={<PanelLoader />}>{dockedPanel ? renderPanelContent() : null}</Suspense>
        </EditorSideRail>
      )}

      {!viewportMaximized && operationMode !== 'live' && (
        <div className="absolute z-40 pointer-events-none" style={{ top: 'var(--fxk-top-h)', bottom: 'var(--fxk-timeline-h)', left: RAIL_WIDTH, right: 0 }}>
          {[...floatingPanels].sort().map(id => (
            <WorkspaceWindow key={id} id={id} title={id === 'library' ? 'Biblioteca de efeitos' : 'Editor de cena'} order={floatingPanels.indexOf(id)} onFocus={() => focusFloating(id)} onDock={() => dockPanel(id)} onClose={() => closeFloating(id)}>
              <Suspense fallback={<PanelLoader />}>{id === 'library' ? <EffectLibrary /> : <SceneEditorPanel onClose={() => closeFloating(id)} />}</Suspense>
            </WorkspaceWindow>
          ))}
        </div>
      )}

      {/* ─── Layer 7: Timeline (Bottom, full width) ── */}
      <div
        className="absolute bottom-0 left-0 right-0 z-30"
        style={{
          height: 'var(--fxk-timeline-h)',
          background: 'hsl(var(--background) / 0.90)',
          backdropFilter: 'blur(12px)',
          borderTop: viewportMaximized ? 'none' : '1px solid hsl(var(--border) / 0.3)',
          overflow: 'hidden',
        }}
      >
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
          <button
            onClick={() => setTimelineCollapsed(!timelineCollapsed)}
            className="flex items-center gap-1 px-3 h-6 rounded-t-lg bg-muted/90 border border-border/30 border-b-0 text-muted-foreground hover:text-foreground transition-all backdrop-blur-sm"
            title={timelineCollapsed ? 'Expandir Timeline' : 'Recolher Timeline'}
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${timelineCollapsed ? 'rotate-180' : ''}`} />
            <span className="text-[9px] font-semibold uppercase tracking-wider">Timeline</span>
          </button>
        </div>
        {!timelineCollapsed && <Timeline />}
      </div>

      {/* ─── Layer 8: GeoLocationSetup (Top-Center) ── */}
      {showGeoSetup && !viewportMaximized && <GeoLocationSetup onClose={() => setShowGeoSetup(false)} />}

      {/* ─── Layer 8b: Viewport Transition Overlay ── */}
      <ViewportTransitionOverlay />


      {/* ─── Layer 9: Overlays & Modals ──────────────── */}
      {showShortcuts && <ShortcutsOverlay onClose={() => setShowShortcuts(false)} />}
      <RadialMenu />
      <LiveCard />
      <SmartScriptAssistant open={smartScriptOpen} onClose={() => setSmartScriptOpen(false)} />

    </div>
  );
}

export default Index;
