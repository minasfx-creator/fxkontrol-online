import React, { lazy, Suspense, useState, useCallback, useEffect, useRef, Component, type ReactNode, type ErrorInfo } from 'react';
import { commandBus } from '@/core/command/CommandBus';
import { useSearchParams } from 'react-router-dom';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoKeyboard } from '@/hooks/useUndoKeyboard';
import { useIsMobile } from '@/hooks/use-mobile';
import { useEditorKeyboardShortcuts } from '@/hooks/useEditorKeyboardShortcuts';
import { useViewportDrop } from '@/hooks/useViewportDrop';
import { Upload, ChevronDown, Sparkles, Paintbrush, Cog, X, Maximize2, Minimize2 } from 'lucide-react';
import ViewportNavControls from '@/components/editor/ViewportNavControls';
import { useDisplayStore } from '@/store/useDisplayStore';
import PanelTabBar, { PANEL_SECTIONS, type PanelId } from '@/components/editor/PanelTabBar';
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
const USBConnectionPanel = lz(() => import('@/components/editor/USBConnectionPanel'));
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
const EasyConnectPanel = lz(() => import('@/components/editor/EasyConnectPanel'));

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

/* ── Nav Controls extracted to src/components/editor/ViewportNavControls.tsx ── */

/* ══════════════════════════════════════════════════════════════════
   INDEX — Immersive Full-Viewport Layout
   ══════════════════════════════════════════════════════════════════ */
function Index() {
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activePanel, setActivePanel] = useState<PanelId | null>(null);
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
  const [timelineHeight, setTimelineHeight] = useState(() => {
    try {
      const raw = localStorage.getItem('fxk-timeline-height');
      const value = raw === null ? 25 : Number(raw);
      return Number.isFinite(value) ? Math.min(100, Math.max(20, value)) : 25;
    } catch { return 25; }
  });
  const [timelineResizing, setTimelineResizing] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const resizePointer = useRef<number | null>(null);
  const restoreTimelineHeight = useRef(timelineHeight < 100 ? timelineHeight : 25);
  const timelineMaximized = !timelineCollapsed && timelineHeight === 100;
  const timelinePanelHeight = timelineCollapsed ? '32px' : `min(${timelineHeight}%, calc(100% - 56px))`;
  useEffect(() => {
    if (timelineResizing) return;
    try { localStorage.setItem('fxk-timeline-height', String(timelineHeight)); } catch { /* preferences unavailable */ }
  }, [timelineHeight, timelineResizing]);
  const updateTimelineHeight = (clientY: number) => {
    const rect = workspaceRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 56) return;
    const next = clientY <= rect.top + 56 ? 100 : Math.min(100, Math.max(20, (rect.bottom - clientY) / rect.height * 100));
    setTimelineHeight(next);
    if (next < 100) restoreTimelineHeight.current = next;
  };
  const toggleTimelineMaximize = () => {
    if (timelineMaximized) setTimelineHeight(restoreTimelineHeight.current);
    else {
      if (timelineHeight < 100) restoreTimelineHeight.current = timelineHeight;
      setTimelineHeight(100);
      setTimelineCollapsed(false);
    }
  };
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

  const openPositionsPanel = useCallback(() => setActivePanel('positions' as PanelId), []);

  // Keyboard shortcuts (extracted to hook)
  useEditorKeyboardShortcuts({
    selectedPositionId, activePanel, viewportMaximized,
    setShowPositionEditor, setShowShortcuts, setSmartScriptOpen, setViewportMaximized,
    onOpenPositionEditor: openPositionsPanel,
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
    setActivePanel((prev) => {
      const next = prev === id ? null : id;
      if (next && SHARED_PANEL_IDS.has(next)) setLeftDockOpen(null);
      return next;
    });
  }, []);

  const handleLocationSelected = useCallback((location: { name: string; lat: number; lng: number }) => {
    useProjectStore.getState().setGpsOrigin({ lat: location.lat, lng: location.lng, heading: 0, altitude: 0 });
    window.dispatchEvent(new CustomEvent('box-select-active', { detail: false }));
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
        {activePanel === 'positions' && <PositionWindow onClose={() => setActivePanel(null)} />}
        {activePanel === 'properties' && <PropertiesPanel />}
        {activePanel === 'fountains' && <FountainPanel onClose={() => setActivePanel(null)} />}
        {activePanel === 'script' && <ScriptWindow />}
        {activePanel === 'swarmgpt-status' && (
          <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 pt-9" aria-label="Status do SwarmGPT">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold">SwarmGPT</h2>
            </div>
            <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">Módulo em recuperação — indisponível para execução.</p>
            <p className="text-xs text-muted-foreground">As versões 2.0 e 3.0 estão presentes no repositório, mas a integração ainda não foi validada.</p>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2"><dt>Arquivos V2 / V3</dt><dd>Localizados</dd></div>
              <div className="flex justify-between gap-2"><dt>Dependências</dt><dd>Em revisão</dd></div>
              <div className="flex justify-between gap-2"><dt>Integração funcional</dt><dd>Pendente</dd></div>
            </dl>
            <a className="text-xs text-primary underline" href="https://github.com/minasfx-creator/fxkontrol-online/pull/111" target="_blank" rel="noopener noreferrer">Acompanhar recuperação no GitHub</a>
            <p className="text-xs text-muted-foreground">Este painel é apenas informativo. Não gera nem executa programação e não altera o projeto.</p>
          </section>
        )}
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
        {activePanel === 'usb' && <USBConnectionPanel onClose={() => setActivePanel(null)} />}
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
        {activePanel === 'easyconnect' && <EasyConnectPanel onClose={() => setActivePanel(null)} />}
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
          <CanvasErrorBoundary><Suspense fallback={<CanvasLoader />}><SkyCanvas key="mobile-skycanvas" /></Suspense></CanvasErrorBoundary>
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

        <MobileFloatingPanel activeTab={mobileTab} height={mobilePanelHeight} onHeightChange={setMobilePanelHeight} onDismiss={handleDismissPanel} title={mobileTab === 'timeline' ? 'Linha do tempo' : mobileTab === 'assets' ? 'Biblioteca de efeitos' : mobileTab === 'properties' ? 'Propriedades' : mobileTab === 'more' ? 'Painéis' : activePanel ? panelLabels.get(activePanel) : undefined}>
          {mobileTab === 'timeline' && <Timeline />}
          {mobileTab === 'assets' && <EffectLibrary />}
          {mobileTab === 'properties' && <PropertiesPanel />}
          {mobileTab === 'more' && <UnifiedPanelMenu activePanel={activePanel} onSelectPanel={(id) => { handleMobileOpenPanel(id); setMobileTab(null); setMobilePanelHeight('full'); }} variant="sheet" onDismiss={handleDismissPanel} />}
          {mobileTab && !['timeline', 'assets', 'properties', 'more'].includes(mobileTab) && activePanel && !isConsolePanel && <Suspense fallback={<PanelLoader />}>{renderPanelContent()}</Suspense>}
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

  // ═══ DESKTOP LAYOUT — Full Immersive Viewport ═══
  return (
    <div ref={workspaceRef} className="absolute inset-0 overflow-hidden bg-background">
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
        <Suspense fallback={null}>
          <ShowStarterGuide />
          <AddPositionWizardHost />
        </Suspense>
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
        <div className="absolute top-14 right-0 z-40" style={{ bottom: timelinePanelHeight, transition: timelineResizing ? 'none' : 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)' }}>
          <PanelTabBar activePanel={activePanel} onTogglePanel={handleTogglePanel} />
        </div>
      )}

      {/* ─── Layer 3: Floating Panel (z-40) ─────────── */}
      {activePanel && !viewportMaximized && (
        <div
          className="absolute top-14 right-[52px] z-40 w-[420px] max-w-[40vw]"
          style={{
            bottom: timelinePanelHeight,
            transition: timelineResizing ? 'none' : 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            background: 'hsl(var(--background) / 0.90)',
            backdropFilter: 'blur(16px) saturate(1.4)',
            borderLeft: '1px solid hsl(var(--border) / 0.3)',
            borderBottom: '1px solid hsl(var(--border) / 0.2)',
          }}
        >
          {/* Close button */}
          <button
            onClick={() => setActivePanel(null)}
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
        <div className="absolute top-14 left-0 z-40 w-[44px] flex flex-col items-center py-2 gap-1" style={{ bottom: timelinePanelHeight, transition: timelineResizing ? 'none' : 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)', background: 'hsl(var(--background) / 0.50)', backdropFilter: 'blur(8px)', borderRight: '1px solid hsl(var(--border) / 0.2)' }}>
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
            bottom: timelinePanelHeight,
            transition: timelineResizing ? 'none' : 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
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
        className="absolute bottom-0 left-0 right-0 z-[45] flex flex-col"
        style={{
          height: viewportMaximized ? '0px' : timelinePanelHeight,
          background: 'hsl(var(--background) / 0.90)',
          backdropFilter: 'blur(12px)',
          borderTop: viewportMaximized ? 'none' : '1px solid hsl(var(--border) / 0.3)',
          transition: timelineResizing ? 'none' : 'height 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          overflow: 'hidden',
        }}
      >
        {!viewportMaximized && (
          <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-border/30 bg-card px-2">
            <button type="button" aria-expanded={!timelineCollapsed}
              onClick={() => setTimelineCollapsed(value => !value)}
              className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
              title={timelineCollapsed ? 'Expandir Timeline' : 'Recolher Timeline'}>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${timelineCollapsed ? 'rotate-180' : ''}`} />
              Timeline
            </button>
            <div role="separator" tabIndex={0} aria-label="Altura da timeline" aria-orientation="horizontal"
              aria-valuemin={20} aria-valuemax={100} aria-valuenow={Math.round(timelineHeight)}
              title="Arraste para cima ou para baixo; duplo clique para maximizar"
              className="flex h-full min-w-0 flex-1 cursor-ns-resize touch-none select-none items-center justify-center hover:bg-primary/10 focus-visible:outline focus-visible:outline-primary"
              onPointerDown={event => {
                if (event.button !== 0 || resizePointer.current !== null) return;
                event.preventDefault();
                resizePointer.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                setTimelineCollapsed(false);
                setTimelineResizing(true);
              }}
              onPointerMove={event => { if (resizePointer.current === event.pointerId) updateTimelineHeight(event.clientY); }}
              onPointerUp={event => {
                if (resizePointer.current !== event.pointerId) return;
                resizePointer.current = null;
                setTimelineResizing(false);
              }}
              onPointerCancel={() => { resizePointer.current = null; setTimelineResizing(false); }}
              onLostPointerCapture={() => { resizePointer.current = null; setTimelineResizing(false); }}
              onDoubleClick={toggleTimelineMaximize}
              onKeyDown={event => {
                if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                setTimelineCollapsed(false);
                const next = event.key === 'Home' ? 20 : event.key === 'End' ? 100 : Math.max(20, Math.min(100, timelineHeight + (event.key === 'ArrowUp' ? 5 : -5)));
                setTimelineHeight(next);
                if (next < 100) restoreTimelineHeight.current = next;
              }}>
              <span className="h-1 w-12 rounded-full bg-muted-foreground/40" />
            </div>
            <button type="button" aria-label={timelineMaximized ? 'Restaurar altura da timeline' : 'Maximizar timeline'}
              title={timelineMaximized ? 'Restaurar altura' : 'Maximizar timeline'}
              onClick={toggleTimelineMaximize} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
              {timelineMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {timelineMaximized ? 'Restaurar' : 'Maximizar'}
            </button>
          </div>
        )}
        {!timelineCollapsed && !viewportMaximized && <div className="min-h-0 flex-1 overflow-hidden"><Timeline /></div>}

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
