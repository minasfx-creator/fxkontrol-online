import React, { lazy, Suspense, useState, useCallback, useEffect, Component, type ReactNode, type ErrorInfo } from 'react';
import { commandBus } from '@/core/command/CommandBus';
import { useSearchParams } from 'react-router-dom';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoKeyboard } from '@/hooks/useUndoKeyboard';
import { useIsMobile } from '@/hooks/use-mobile';
import { useEditorKeyboardShortcuts } from '@/hooks/useEditorKeyboardShortcuts';
import { useViewportDrop } from '@/hooks/useViewportDrop';
import { Upload, ChevronDown, Sparkles, Paintbrush, Cog, X } from 'lucide-react';
import ViewportNavControls from '@/components/editor/ViewportNavControls';
import { useDisplayStore } from '@/store/useDisplayStore';
import type { WorldShowPreset } from '@/data/worldShowPresets';
import PanelTabBar, { type PanelId } from '@/components/editor/PanelTabBar';
import { type MobileTab } from '@/components/editor/MobileTabBar';

// ── Critical-path (static): shell chrome loaded immediately ──
import Toolbar from '@/components/editor/Toolbar';
import CrashRecoveryBanner from '@/components/editor/CrashRecoveryBanner';
import BoxSelectOverlay from '@/components/editor/BoxSelectOverlay';
import SelectionModeBar from '@/components/editor/SelectionModeBar';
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

// ── All panels — loaded on-demand only when opened ──
const PositionWindow = lz(() => import('@/components/editor/PositionWindow'));
const ScriptWindow = lz(() => import('@/components/editor/ScriptWindow'));
const EffectEditor = lz(() => import('@/components/editor/EffectEditor'));
const WindCameraPanel = lz(() => import('@/components/editor/WindCameraPanel'));
const ReportsPanel = lz(() => import('@/components/editor/ReportsPanel'));
const RackManager = lz(() => import('@/components/editor/RackManager'));
const AddressingPanel = lz(() => import('@/components/editor/AddressingPanel'));
const InventoryPanel = lz(() => import('@/components/editor/InventoryPanel'));
const WaypointEditor = lz(() => import('@/components/editor/WaypointEditor'));
const BoidsPanel = lz(() => import('@/components/editor/BoidsPanel'));
const PIDPanel = lz(() => import('@/components/editor/PIDPanel'));
const DMXPanel = lz(() => import('@/components/editor/dmx/DMXPanel'));
const BatteryPanel = lz(() => import('@/components/editor/BatteryPanel'));
const MAVLinkPanel = lz(() => import('@/components/editor/MAVLinkPanel'));
const SMPTEPanel = lz(() => import('@/components/editor/SMPTEPanel'));
const GoogleMapsPanel = lz(() => import('@/components/editor/GoogleMapsPanel'));
const DiagnosticPanel = lz(() => import('@/components/editor/DiagnosticPanel'));
const QAStudioPanel = lz(() => import('@/components/editor/QAStudioPanel'));
const LogisticsPanel = lz(() => import('@/components/editor/LogisticsPanel'));
const SwarmGPTPanel = lz(() => import('@/components/editor/SwarmGPTPanel'));
const SynesthesiaPanel = lz(() => import('@/components/editor/SynesthesiaPanel'));
const FiringExportPanel = lz(() => import('@/components/editor/FiringExportPanel'));
const LabelsPanel = lz(() => import('@/components/editor/LabelsPanel'));
const VideoRecorderPanel = lz(() => import('@/components/editor/VideoRecorderPanel'));
const ModelImportPanel = lz(() => import('@/components/editor/ModelImportPanel'));
const SupplierCatalogPanel = lz(() => import('@/components/editor/SupplierCatalogPanel'));
const SafetyPanel = lz(() => import('@/components/editor/SafetyPanel'));
const ScriptingToolsPanel = lz(() => import('@/components/editor/ScriptingToolsPanel'));
const AudienceAnalyzerPanel = lz(() => import('@/components/editor/AudienceAnalyzerPanel'));
const IndoorSimPanel = lz(() => import('@/components/editor/IndoorSimPanel'));
const ChainEditorPanel = lz(() => import('@/components/editor/ChainEditorPanel'));
const PositionGroupsPanel = lz(() => import('@/components/editor/PositionGroupsPanel'));
const SceneEditorPanel = lz(() => import('@/components/editor/SceneEditorPanel'));
const SoundLevelPanel = lz(() => import('@/components/editor/SoundLevelPanel'));
const AROverlayPanel = lz(() => import('@/components/editor/AROverlayPanel'));
const ShowSharePanel = lz(() => import('@/components/editor/ShowSharePanel'));
const ParticleEditorPanel = lz(() => import('@/components/editor/ParticleEditorPanel'));
const VersioningPanel = lz(() => import('@/components/editor/VersioningPanel'));
const WeatherPanel = lz(() => import('@/components/editor/WeatherPanel'));
const CollisionPanel = lz(() => import('@/components/editor/CollisionPanel'));
const ClientApprovalPanel = lz(() => import('@/components/editor/ClientApprovalPanel'));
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
const StoryboardPanel = lz(() => import('@/components/editor/StoryboardPanel'));

const ShowInspectorPanel = lz(() => import('@/components/editor/ShowInspectorPanel'));
const LightProgramPanel = lz(() => import('@/components/editor/LightProgramPanel'));
const FlightCheckTab = lz(() => import('@/components/editor/safety/FlightCheckTab'));
const TakeoffGridPanel = lz(() => import('@/components/editor/TakeoffGridPanel'));
const TransitionPlannerPanel = lz(() => import('@/components/editor/TransitionPlannerPanel'));
const LaserControlPanel = lz(() => import('@/components/editor/LaserControlPanel'));
const UnifiedConnectPanel = lz(() => import('@/components/editor/connect/UnifiedConnectPanel'));
const VideoChoreoPanel = lz(() => import('@/components/editor/VideoChoreoPanel'));
const ShowvenEquipmentPanel = lz(() => import('@/components/editor/ShowvenEquipmentPanel'));
const GenerativeEffectsPanel = lz(() => import('@/components/editor/GenerativeEffectsPanel'));
const SetlistPanel = lz(() => import('@/components/editor/SetlistPanel'));
const RiderPanel = lz(() => import('@/components/editor/RiderPanel'));
const BudgetPanel = lz(() => import('@/components/editor/BudgetPanel'));
const ShowPreviewPanel = lz(() => import('@/components/editor/ShowPreviewPanel'));
const MobileLinkPanel = lz(() => import('@/components/editor/MobileLinkPanel'));
const MobileLinkMonitor = lz(() => import('@/components/editor/MobileLinkMonitor'));
const SiteModelsPanel = lz(() => import('@/components/editor/SiteModelsPanel'));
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
const VenueQuickSelector = lz(() => import('@/components/editor/VenueQuickSelector'));
const VenueShowOverlay = lz(() => import('@/components/editor/VenueShowOverlay'));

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
          <p className="text-sm font-semibold text-foreground">3D Engine Error</p>
          <p className="text-xs text-muted-foreground">WebGL context could not be initialized.</p>
          <button className="text-xs text-primary underline" onClick={() => { this.setState({ hasError: false }); window.location.reload(); }}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}

function PanelLoader() {
  return (
    <div className="w-full h-32 flex items-center justify-center">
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

/* ── Nav Controls extracted to src/components/editor/ViewportNavControls.tsx ── */


/* ══ Panel registry — O(1) lookup, Open/Closed: novos painéis só entram aqui ══ */
const PANEL_REGISTRY: Partial<Record<PanelId, React.ComponentType<any>>> = {
  positions: PositionWindow,
  properties: PropertiesPanel,
  script: ScriptWindow,
  waypoints: WaypointEditor,
  effects: EffectEditor,
  wind: WindCameraPanel,
  reports: ReportsPanel,
  racks: RackManager,
  addressing: AddressingPanel,
  inventory: InventoryPanel,
  boids: BoidsPanel,
  pid: PIDPanel,
  dmx: DMXPanel,
  battery: BatteryPanel,
  mavlink: MAVLinkPanel,
  smpte: SMPTEPanel,
  maps: GoogleMapsPanel,
  diagnostic: DiagnosticPanel,
  logistics: LogisticsPanel,
  swarmgpt: SwarmGPTPanel,
  synesthesia: SynesthesiaPanel,
  firing: FiringExportPanel,
  labels: LabelsPanel,
  video: VideoRecorderPanel,
  models: ModelImportPanel,
  suppliers: SupplierCatalogPanel,
  safety: SafetyPanel,
  scripting: ScriptingToolsPanel,
  audience: AudienceAnalyzerPanel,
  indoor: IndoorSimPanel,
  chains: ChainEditorPanel,
  groups: PositionGroupsPanel,
  scene: SceneEditorPanel,
  soundlevel: SoundLevelPanel,
  aroverlay: AROverlayPanel,
  share: ShowSharePanel,
  particles: ParticleEditorPanel,
  versioning: VersioningPanel,
  weather: WeatherPanel,
  collisions: CollisionPanel,
  approval: ClientApprovalPanel,
  trajectory: TrajectoryOptimizerPanel,
  templates: ShowTemplatesPanel,
  telemetry: TelemetryDashboard,
  flightlog: FlightLogPanel,
  marketplace: TemplateMarketplace,
  sitelayout: SiteLayoutPanel,
  showsettings: ShowSettingsPanel,
  calibration: ManufacturerCalibrationPanel,
  livefiring: LiveFiringPanel,
  fleet: FleetManagementPanel,
  geofence: GeofencePanel,
  storyboard: StoryboardPanel,
  showcontrol: ShowCommanderPanel,
  inspector: ShowInspectorPanel,
  lightprogram: LightProgramPanel,
  safetycheck: FlightCheckTab,
  takeoffgrid: TakeoffGridPanel,
  transitions: TransitionPlannerPanel,
  lasercontrol: LaserControlPanel,
  videochoreo: VideoChoreoPanel,
  showven: ShowvenEquipmentPanel,
  generative: GenerativeEffectsPanel,
  sitemodels: SiteModelsPanel,
  setlist: SetlistPanel,
  rider: RiderPanel,
  budget: BudgetPanel,
  showpreview: ShowPreviewPanel,
  mobilelink: MobileLinkPanel,
  linkmonitor: MobileLinkMonitor,
  bluetooth: BluetoothPanel,
  nfc: NFCPairPanel,
  dmxoutput: DMXOutputPanel,
  controllers: VirtualControllerHub,
  fieldmap: FieldMap2D,
  connections: ConnectionManagerPanel,
  radio: RadioControlPanel,
  ma3: MA3ControlPanel,
  sacnmonitor: SACNMonitorPanel,
  qastudio: QAStudioPanel,
};

/* Painéis que precisam de props extras além de onClose */
const SPECIAL_PANELS: Partial<Record<PanelId, React.ComponentType<any>>> = {
  usb: ({ onClose }: any) => <UnifiedConnectPanel initialTab="usb" onClose={onClose} />,
  easyconnect: ({ onClose }: any) => <UnifiedConnectPanel initialTab="discover" onClose={onClose} />,
  remotecontrol: ({ onClose, remoteMode }: any) => <RemoteControlPanel onClose={onClose} initialMode={remoteMode} />,
  showcommander: ({ onClose, onOpenPanel }: any) => <ShowCommanderPanel onClose={onClose} onOpenPanel={onOpenPanel} />,
};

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
  const [venueSelector, setVenueSelector] = useState(false);
  const [venueOverlay, setVenueOverlay] = useState<WorldShowPreset | null>(null);
  const [appPhase, setAppPhase] = useState<'cinematic' | 'splash' | 'editor'>('editor');
  const [showGeoSetup, setShowGeoSetup] = useState(false);
  const [showPositionEditor, setShowPositionEditor] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab | null>(null);
  const [smartScriptOpen, setSmartScriptOpen] = useState(false);
  const [mobilePanelHeight, setMobilePanelHeight] = useState<'collapsed' | 'half' | 'full'>('collapsed');
  const [isDragOver, setIsDragOver] = useState(false);
  const [remoteMode, setRemoteMode] = useState<'cloud' | 'wifi-auto'>('cloud');
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);
  const [viewportMaximized, setViewportMaximized] = useState(false);
  const [leftDockOpen, setLeftDockOpen] = useState<string | null>(null);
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

  // Keyboard shortcuts (extracted to hook)
  useEditorKeyboardShortcuts({
    selectedPositionId, activePanel, viewportMaximized,
    setShowPositionEditor, setShowShortcuts, setSmartScriptOpen, setViewportMaximized,
  });

  // Drag-drop (extracted to hook)
  const { onDragOver, onDragLeave, onDrop } = useViewportDrop(setIsDragOver);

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

  const SHARED_PANEL_IDS = new Set(['effects', 'scene', 'showsettings']);

  const handleTogglePanel = useCallback((id: PanelId) => {
    // Intercept worldshows — open VenueQuickSelector instead of panel
    if (id === 'worldshows') {
      setVenueSelector(true);
      return;
    }
    setActivePanel((prev) => {
      const next = prev === id ? null : id;
      if (next && SHARED_PANEL_IDS.has(next)) setLeftDockOpen(null);
      return next;
    });
  }, []);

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
    const close = () => setActivePanel(null);
    const Special = SPECIAL_PANELS[activePanel];
    if (Special) return <Special onClose={close} remoteMode={remoteMode} onOpenPanel={(id: string) => setActivePanel(id as PanelId)} />;
    const Component = PANEL_REGISTRY[activePanel];
    return Component ? <Component onClose={close} /> : null;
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
            <MobileHUD />
            <MobileQuickActions panelOpen={mobilePanelHeight !== 'collapsed'} />
          </>
        )}

        <MobileFloatingPanel activeTab={mobileTab} height={mobilePanelHeight} onHeightChange={setMobilePanelHeight} onDismiss={handleDismissPanel} title={mobileTab === 'timeline' ? 'Timeline' : mobileTab === 'assets' ? 'Effects Library' : mobileTab === 'properties' ? 'Properties' : mobileTab === 'more' ? 'Painéis' : activePanel ?? undefined}>
          {mobileTab === 'timeline' && <Timeline />}
          {mobileTab === 'assets' && <EffectLibrary />}
          {mobileTab === 'properties' && <PropertiesPanel />}
          {mobileTab === 'more' && <UnifiedPanelMenu activePanel={activePanel} onSelectPanel={(id) => { handleMobileOpenPanel(id); setMobileTab(null); setMobilePanelHeight('full'); }} variant="sheet" onDismiss={handleDismissPanel} />}
          {mobileTab && !['timeline', 'assets', 'properties', 'more'].includes(mobileTab) && activePanel && !isConsolePanel && <Suspense fallback={<PanelLoader />}>{renderPanelContent()}</Suspense>}
        </MobileFloatingPanel>

        {/* Regular panels in floating sheet */}
        {activePanel && !isConsolePanel && mobileTab === null && mobilePanelHeight !== 'collapsed' && (
          <MobileFloatingPanel activeTab={'more' as MobileTab} height={mobilePanelHeight} onHeightChange={setMobilePanelHeight} onDismiss={handleDismissPanel} title={activePanel}>
            <Suspense fallback={<PanelLoader />}>{renderPanelContent()}</Suspense>
          </MobileFloatingPanel>
        )}

        {/* Console panels open fullscreen landscape */}
        {isConsolePanel && (
          <MobileConsoleFullscreen
            title={activePanel}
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

  // ═══ DESKTOP LAYOUT — Full Immersive Viewport ═══
  return (
    <div className="absolute inset-0 overflow-hidden bg-background">
      <h1 className="sr-only">Editor 3D de shows profissionais de pirotecnia e drones — FX KONTROL</h1>
      <EngineProvider />

      {/* ─── Layer 0: Full-screen 3D Canvas ────────────── */}
      <div
        className="absolute inset-0 w-full h-full z-0 br2049-atmosphere"
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <CanvasErrorBoundary>
          <Suspense fallback={<CanvasLoader />}>
            <SkyCanvas />
          </Suspense>
        </CanvasErrorBoundary>
        <BoxSelectOverlay />
        <SelectionModeBar />
        {isDragOver && (
          <div className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center bg-primary/5 border-2 border-dashed border-primary/30 backdrop-blur-[2px]">
            <div className="flex flex-col items-center gap-2 text-primary">
              <Upload className="h-10 w-10 animate-bounce" />
              <p className="text-sm font-semibold">Solte o arquivo para importar</p>
            </div>
          </div>
        )}
      </div>

      {/* ─── Layer 1: Top Bar (z-50) ─────────────────── */}
      <div className="absolute top-0 left-0 right-0 z-50">
        <CrashRecoveryBanner />
        <Toolbar onOpenPanel={(id) => handleTogglePanel(id as PanelId)} isMaximized={viewportMaximized} onToggleMaximize={() => setViewportMaximized(v => !v)} />
      </div>

      {/* ─── Layer 2: Right Dock (icon bar, z-40) ──── */}
      {!viewportMaximized && (
        <div className="absolute top-14 right-0 z-40" style={{ bottom: timelineCollapsed ? '32px' : '25vh', transition: 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)' }}>
          <PanelTabBar activePanel={activePanel} onTogglePanel={handleTogglePanel} />
        </div>
      )}

      {/* ─── Layer 3: Floating Panel (z-40) ─────────── */}
      {activePanel && !viewportMaximized && (
        <div
          className="absolute top-14 right-[52px] z-40 w-[420px] max-w-[40vw]"
          style={{
            bottom: timelineCollapsed ? '32px' : '25vh',
            transition: 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            background: 'hsl(var(--background) / 0.90)',
            backdropFilter: 'blur(16px) saturate(1.4)',
            borderLeft: '1px solid hsl(var(--border) / 0.3)',
            borderBottom: '1px solid hsl(var(--border) / 0.2)',
          }}
        >
          {/* Close button */}
          <button
            onClick={() => setActivePanel(null)}
            aria-label="Fechar painel"
            className="absolute top-2 right-2 z-10 w-6 h-6 flex items-center justify-center rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
          >
            <X className="w-3 h-3 text-muted-foreground" />

          </button>
          <div className="h-full overflow-hidden flex flex-col">
            <Suspense fallback={<PanelLoader />}>{renderPanelContent()}</Suspense>
          </div>
        </div>
      )}

      {/* ─── Layer 4: Left Dock (z-40, icons only) ─── */}
      {!viewportMaximized && (
        <div className="absolute top-14 left-0 z-40 w-[44px] flex flex-col items-center py-2 gap-1" style={{ bottom: timelineCollapsed ? '32px' : '25vh', transition: 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)', background: 'hsl(var(--background) / 0.50)', backdropFilter: 'blur(8px)', borderRight: '1px solid hsl(var(--border) / 0.2)' }}>
          {[
            { id: 'effects', icon: Sparkles, label: 'Effects' },
            { id: 'scene', icon: Paintbrush, label: 'Scene' },
            { id: 'showsettings', icon: Cog, label: 'Settings' },
          ].map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => { const next = leftDockOpen === item.id ? null : item.id; setLeftDockOpen(next); if (next && SHARED_PANEL_IDS.has(next as PanelId)) setActivePanel(null); }}
                title={item.label}
                aria-label={item.label}
                aria-pressed={leftDockOpen === item.id}
                className={`w-9 h-9 flex items-center justify-center rounded-lg transition-all ${leftDockOpen === item.id ? 'bg-muted/30 text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/20'}`}
              >

                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>
      )}

      {/* ─── Left Dock Floating Panel ──────────────── */}
      {leftDockOpen && !viewportMaximized && (
        <div
          className="absolute top-14 left-[44px] z-40 w-[280px]"
          style={{
            bottom: timelineCollapsed ? '32px' : '25vh',
            transition: 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            background: 'hsl(var(--background) / 0.92)',
            backdropFilter: 'blur(16px) saturate(1.4)',
            borderRight: '1px solid hsl(var(--border) / 0.3)',
          }}
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-border/10">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {leftDockOpen === 'effects' ? 'Effect Library' : leftDockOpen === 'scene' ? 'Scene Editor' : 'Settings'}
            </span>
            <button onClick={() => setLeftDockOpen(null)} className="w-5 h-5 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-all">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="h-[calc(100%-36px)] overflow-y-auto">
            {leftDockOpen === 'effects' && <EffectLibrary />}
            {leftDockOpen === 'scene' && <SceneEditorPanel onClose={() => setLeftDockOpen(null)} />}
            {leftDockOpen === 'showsettings' && <ShowSettingsPanel onClose={() => setLeftDockOpen(null)} />}
          </div>
        </div>
      )}

      {/* ─── Layer 6: Nav Controls (Bottom-Right) ──── */}
      {!viewportMaximized && <ViewportNavControls />}

      {/* ─── Layer 7: Timeline (Bottom, full width) ── */}
      <div
        className="absolute bottom-0 left-0 right-0 z-30"
        style={{
          height: viewportMaximized ? '0px' : timelineCollapsed ? '32px' : '25vh',
          background: 'hsl(var(--background) / 0.90)',
          backdropFilter: 'blur(12px)',
          borderTop: viewportMaximized ? 'none' : '1px solid hsl(var(--border) / 0.3)',
          transition: 'height 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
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

      {/* ─── Venue AR HUD Overlay ─── */}
      {venueOverlay && (
        <VenueShowOverlay
          preset={venueOverlay}
          onComplete={() => setVenueOverlay(null)}
        />
      )}

      {/* ─── Venue Quick Selector ─── */}
      <VenueQuickSelector
        open={venueSelector}
        onClose={() => setVenueSelector(false)}
        onSelect={(preset) => {
          setVenueSelector(false);
          // Trigger viewport transition
          window.dispatchEvent(new CustomEvent('viewport-transition', {
            detail: { locationName: `${preset.flag} ${preset.name}`, holdMs: 1000 },
          }));
          // After fade-out, show AR overlay
          setTimeout(() => setVenueOverlay(preset), 500);
        }}
      />

      {/* ─── Layer 9: Overlays & Modals ──────────────── */}
      {showShortcuts && <ShortcutsOverlay onClose={() => setShowShortcuts(false)} />}
      <RadialMenu />
      <LiveCard />
      <SmartScriptAssistant open={smartScriptOpen} onClose={() => setSmartScriptOpen(false)} />

    </div>
  );
}

export default Index;
