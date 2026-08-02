/**
 * CommandCenter — FXK 2.0 Execution Hub
 * 7 focused consoles: 4 main + Show Control + Module + DMX Monitor
 * Landscape mobile: game-style HUD with side rail + top bar
 */
import { useState, useCallback, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import { StatusChips, SidebarStatusWidget } from '@/components/editor/CommandStatusIndicators';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ambientSound } from '@/lib/ambientSound';
import FullscreenablePanel from '@/components/editor/FullscreenablePanel';
import { useIsMobile } from '@/hooks/use-mobile';
import { useFireOneHardware } from '@/hooks/useFireOneHardware';
import { usePBusHardware } from '@/hooks/usePBusHardware';
import { useLiveSfxStore } from '@/store/useLiveSfxStore';
import { cn } from '@/lib/utils';
import {
  Zap, Flame, Gauge, Layers, Activity, Cpu, Radio,
  Shield, Map, Menu, Maximize, AlertOctagon, Target,
  FileText, FileOutput, Wifi, BookOpen, Gamepad2, FileCode2, FileBarChart, Search, X
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { CONSOLE_LOGOS } from '@/components/editor/ConsoleLogos';
import ConsoleBootSequence from '@/components/editor/ConsoleBootSequence';
import TacticalMinimap from '@/components/editor/TacticalMinimap';

// Lazy-loaded heavy panels — code-split into separate chunks
const LiveFiringPanel = lazy(() => import('@/components/editor/LiveFiringPanel'));
const MA3ControlPanel = lazy(() => import('@/components/editor/MA3ControlPanel'));
const DroneCommandPanel = lazy(() => import('@/components/editor/DroneCommandPanel'));
const ShowCommanderPanel = lazy(() => import('@/components/editor/ShowCommanderPanel'));
const FXKNetPanel = lazy(() => import('@/components/editor/live-firing/FXKNetPanel'));
const DMXMonitorPanel = lazy(() => import('@/components/editor/dmx/DMXMonitorPanel'));
const FieldTestDesktop = lazy(() => import('@/components/editor/FieldTestDesktop'));
const UnifiedConnectPanel = lazy(() => import('@/components/editor/connect/UnifiedConnectPanel'));
const VerificationConsole = lazy(() => import('@/components/editor/VerificationBar'));
const ContinuityMatrix = lazy(() => import('@/components/editor/ContinuityMatrix'));
const ShowPlanInspector = lazy(() => import('@/components/editor/ShowPlanInspector'));
const SystemOverviewConsole = lazy(() => import('@/components/editor/SystemOverviewConsole'));
const SafetyConsole = lazy(() => import('@/components/editor/SafetyConsole'));
const FieldDiagnosticsConsole = lazy(() => import('@/components/editor/FieldDiagnosticsConsole'));
const FireOneExportConsole = lazy(() => import('@/components/editor/FireOneExportConsole'));
const DMXArtNetConsole = lazy(() => import('@/components/editor/DMXArtNetConsole'));
const AuditBlackBoxConsole = lazy(() => import('@/components/editor/AuditBlackBoxConsole'));
const CueValidationConsole = lazy(() => import('@/components/editor/CueValidationConsole'));
const AddressingConsole = lazy(() => import('@/components/editor/AddressingConsole'));
const ExecutionStatusConsole = lazy(() => import('@/components/editor/ExecutionStatusConsole'));
const ExportReadinessPanel = lazy(() => import('@/components/editor/ExportReadinessPanel'));
const CurrentStateMatrix = lazy(() => import('@/components/editor/CurrentStateMatrix'));
const HardwareOverview = lazy(() => import('@/components/editor/HardwareOverview'));
const RelayBankMonitor = lazy(() => import('@/components/editor/RelayBankMonitor'));
const BatteryPowerMonitor = lazy(() => import('@/components/editor/BatteryPowerMonitor'));
const MuxContinuityMonitor = lazy(() => import('@/components/editor/MuxContinuityMonitor'));
const ArtNetDMXMonitor = lazy(() => import('@/components/editor/ArtNetDMXMonitor'));
const ReadinessDashboard = lazy(() => import('@/components/editor/ReadinessDashboard'));
const SafetySummaryBar = lazy(() => import('@/components/editor/SafetySummaryBar'));
const ManualComplianceMatrix = lazy(() => import('@/components/editor/ManualComplianceMatrix'));
const UnrealIntegrationConsole = lazy(() => import('@/components/editor/UnrealIntegrationConsole'));
const SwarmContractInspector = lazy(() => import('@/components/editor/SwarmContractInspector'));
const ExecutiveReportConsole = lazy(() => import('@/components/editor/ExecutiveReportConsole'));

function PanelLoader() {
  return (
    <div className="flex-1 flex items-center justify-center bg-background/80">
      <div className="flex flex-col items-center gap-2">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-[9px] font-mono tracking-widest text-muted-foreground/50 uppercase">Loading Console</span>
      </div>
    </div>
  );
}
// ── Types ──
type CommandMode =
  | 'pyro_fire' | 'super_dmx' | 'fxk_light' | 'drone_ops'
  | 'show_control' | 'module' | 'dmx_monitor' | 'field_test' | 'hardware'
  | 'verification' | 'continuity'
  | 'sys_overview' | 'safety_console' | 'field_diag' | 'fireone_export' | 'dmx_artnet' | 'audit_blackbox'
  | 'cue_validation' | 'addressing' | 'execution_status'
  | 'export_readiness' | 'state_matrix'
  | 'hw_overview' | 'relay_bank' | 'battery_power' | 'mux_continuity' | 'artnet_monitor' | 'readiness'
  | 'manual_compliance' | 'unreal_status' | 'swarm_contract' | 'exec_report';

// Fire modes get full LiveFiringPanel chrome (ARM, CUE keys, PANIC)
const FIRE_MODES: CommandMode[] = ['pyro_fire', 'super_dmx'];
const isFireMode = (m: CommandMode) => FIRE_MODES.includes(m);

// ── Console Accent Config ──
const CONSOLE_ACCENTS: Record<string, { color: string; glow: string; label: string; badge: string; subtitle: string }> = {
  pyro_fire:    { color: 'hsl(0 85% 48%)',    glow: 'hsl(0 85% 48% / 0.1)',    label: 'FXK-PYRO',    badge: 'bg-red-500/15 text-red-400 border-red-500/20', subtitle: 'PYROTECHNIC FIRE CONTROL' },
  super_dmx:    { color: 'hsl(200 80% 48%)',   glow: 'hsl(200 80% 48% / 0.1)',   label: 'FXK-DMX',     badge: 'bg-blue-500/15 text-blue-400 border-blue-500/20', subtitle: 'SPECIAL EFFECTS CONSOLE' },
  fxk_light:    { color: 'hsl(240 50% 52%)',   glow: 'hsl(240 50% 52% / 0.08)',  label: 'FXK-LIGHT',   badge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/20', subtitle: 'LIGHTING MANAGEMENT' },
  drone_ops:    { color: 'hsl(165 100% 42%)',  glow: 'hsl(165 100% 42% / 0.08)', label: 'FXK-DRONE',   badge: 'bg-teal-500/15 text-teal-400 border-teal-500/20', subtitle: 'SWARM OPERATIONS' },
  show_control: { color: 'hsl(32 100% 50%)',   glow: 'hsl(32 100% 50% / 0.08)',  label: 'SHOW CTRL',   badge: 'bg-amber-500/15 text-amber-400 border-amber-500/20', subtitle: 'MISSION CONTROL OVERVIEW' },
  module:       { color: 'hsl(270 60% 50%)',   glow: 'hsl(270 60% 50% / 0.08)',  label: 'MODULE',      badge: 'bg-violet-500/15 text-violet-400 border-violet-500/20', subtitle: 'FIELD HARDWARE CTRL' },
  dmx_monitor:  { color: 'hsl(120 70% 42%)',   glow: 'hsl(120 70% 42% / 0.08)',  label: 'DMX MONITOR', badge: 'bg-green-500/15 text-green-400 border-green-500/20', subtitle: 'PROTOCOL ANALYZER' },
  field_test:   { color: 'hsl(0 80% 55%)',     glow: 'hsl(0 80% 55% / 0.1)',    label: 'FIELD TEST',  badge: 'bg-red-500/15 text-red-400 border-red-500/20', subtitle: 'DIAGNOSTIC FIRE TEST' },
  hardware:     { color: 'hsl(190 80% 50%)',   glow: 'hsl(190 80% 50% / 0.1)',  label: 'HARDWARE',    badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'DEVICE CONNECT & MONITOR' },
  verification: { color: 'hsl(120 70% 42%)',   glow: 'hsl(120 70% 42% / 0.08)', label: 'VERIFY',      badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20', subtitle: 'SYSTEM VERIFICATION' },
  continuity:   { color: 'hsl(190 100% 50%)',  glow: 'hsl(190 100% 50% / 0.1)', label: 'CONTINUITY',  badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'IGNITER CONTINUITY MATRIX' },
  sys_overview:   { color: 'hsl(32 100% 50%)',   glow: 'hsl(32 100% 50% / 0.08)',  label: 'OVERVIEW',    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/20', subtitle: 'SYSTEM OVERVIEW' },
  safety_console: { color: 'hsl(0 85% 48%)',     glow: 'hsl(0 85% 48% / 0.1)',     label: 'SAFETY',      badge: 'bg-red-500/15 text-red-400 border-red-500/20', subtitle: 'SAFETY INTERLOCK CONSOLE' },
  field_diag:     { color: 'hsl(190 80% 50%)',   glow: 'hsl(190 80% 50% / 0.1)',   label: 'FIELD DIAG',  badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'HARDWARE DIAGNOSTICS' },
  fireone_export: { color: 'hsl(32 100% 50%)',   glow: 'hsl(32 100% 50% / 0.08)',  label: 'FIREONE',     badge: 'bg-amber-500/15 text-amber-400 border-amber-500/20', subtitle: 'FIREONE EXPORT CONSOLE' },
  dmx_artnet:     { color: 'hsl(200 80% 48%)',   glow: 'hsl(200 80% 48% / 0.1)',   label: 'DMX/ARTNET',  badge: 'bg-blue-500/15 text-blue-400 border-blue-500/20', subtitle: 'DMX & ART-NET PROTOCOLS' },
  audit_blackbox: { color: 'hsl(270 60% 50%)',   glow: 'hsl(270 60% 50% / 0.08)',  label: 'AUDIT',       badge: 'bg-violet-500/15 text-violet-400 border-violet-500/20', subtitle: 'AUDIT TRAIL & BLACK BOX' },
  cue_validation: { color: 'hsl(32 100% 50%)',   glow: 'hsl(32 100% 50% / 0.08)',  label: 'CUE VALID',   badge: 'bg-amber-500/15 text-amber-400 border-amber-500/20', subtitle: 'CUE & TIMELINE VALIDATION' },
  addressing:     { color: 'hsl(270 60% 50%)',   glow: 'hsl(270 60% 50% / 0.08)',  label: 'ADDRESSING',  badge: 'bg-violet-500/15 text-violet-400 border-violet-500/20', subtitle: 'PROTOCOL ADDRESSING MAP' },
  execution_status: { color: 'hsl(120 70% 42%)', glow: 'hsl(120 70% 42% / 0.08)', label: 'EXEC STATUS', badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20', subtitle: 'EXECUTION BRIDGE STATUS' },
  export_readiness: { color: 'hsl(32 100% 50%)',  glow: 'hsl(32 100% 50% / 0.08)',  label: 'EXPORT',      badge: 'bg-amber-500/15 text-amber-400 border-amber-500/20', subtitle: 'EXPORT READINESS PANEL' },
  state_matrix:     { color: 'hsl(190 80% 50%)',  glow: 'hsl(190 80% 50% / 0.1)',   label: 'STATE MTX',   badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'CURRENT STATE MATRIX' },
  hw_overview:      { color: 'hsl(190 80% 50%)',  glow: 'hsl(190 80% 50% / 0.1)',   label: 'HW OVERVIEW', badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'HARDWARE OVERVIEW' },
  relay_bank:       { color: 'hsl(190 100% 50%)', glow: 'hsl(190 100% 50% / 0.1)',  label: 'RELAY BANK',  badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'RELAY BANK MONITOR' },
  battery_power:    { color: 'hsl(120 70% 42%)',  glow: 'hsl(120 70% 42% / 0.08)',  label: 'BATTERY',     badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20', subtitle: 'BATTERY & POWER MONITOR' },
  mux_continuity:   { color: 'hsl(190 80% 50%)',  glow: 'hsl(190 80% 50% / 0.1)',   label: 'MUX/CONT',   badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'MUX / CONTINUITY MONITOR' },
  artnet_monitor:   { color: 'hsl(200 80% 48%)',  glow: 'hsl(200 80% 48% / 0.1)',   label: 'ART-NET',     badge: 'bg-blue-500/15 text-blue-400 border-blue-500/20', subtitle: 'ART-NET NODE MONITOR' },
  readiness:        { color: 'hsl(120 70% 42%)',  glow: 'hsl(120 70% 42% / 0.08)',  label: 'READINESS',   badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20', subtitle: 'READINESS DASHBOARD' },
  manual_compliance:{ color: 'hsl(32 100% 50%)',   glow: 'hsl(32 100% 50% / 0.08)',  label: 'COMPLIANCE',  badge: 'bg-amber-500/15 text-amber-400 border-amber-500/20', subtitle: 'MANUAL COMPLIANCE MATRIX' },
  unreal_status:    { color: 'hsl(270 60% 50%)',   glow: 'hsl(270 60% 50% / 0.08)',  label: 'UNREAL',      badge: 'bg-violet-500/15 text-violet-400 border-violet-500/20', subtitle: 'UNREAL INTEGRATION STATUS' },
  swarm_contract:   { color: 'hsl(165 100% 42%)',  glow: 'hsl(165 100% 42% / 0.08)', label: 'SWARM',       badge: 'bg-teal-500/15 text-teal-400 border-teal-500/20', subtitle: 'BP_SWARMMANAGER CONTRACT' },
  exec_report:      { color: 'hsl(190 80% 50%)',   glow: 'hsl(190 80% 50% / 0.1)',   label: 'EXEC RPT',    badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20', subtitle: 'EXECUTIVE STATUS REPORT' },
};

// ── Sidebar Sections ──
const MODE_SECTIONS = [
  {
    label: 'EXECUTION',
    accent: 'text-red-400',
    icon: Flame,
    modes: [
      { key: 'pyro_fire' as CommandMode, label: 'FXK-PYRO', icon: Flame },
      { key: 'super_dmx' as CommandMode, label: 'FXK-DMX', icon: Zap },
      { key: 'fireone_export' as CommandMode, label: 'FIREONE', icon: FileOutput },
      { key: 'export_readiness' as CommandMode, label: 'EXPORT', icon: FileOutput },
      { key: 'execution_status' as CommandMode, label: 'EXEC STATUS', icon: Activity },
    ],
  },
  {
    label: 'MONITORING',
    accent: 'text-amber-400',
    icon: Activity,
    modes: [
      { key: 'sys_overview' as CommandMode, label: 'OVERVIEW', icon: Activity },
      { key: 'state_matrix' as CommandMode, label: 'STATE MTX', icon: Activity },
      { key: 'manual_compliance' as CommandMode, label: 'COMPLIANCE', icon: BookOpen },
      { key: 'exec_report' as CommandMode, label: 'EXEC REPORT', icon: FileBarChart },
      { key: 'show_control' as CommandMode, label: 'SHOW CTRL', icon: Activity },
      { key: 'cue_validation' as CommandMode, label: 'CUE VALID', icon: Layers },
      { key: 'addressing' as CommandMode, label: 'ADDRESSING', icon: Map },
      { key: 'dmx_monitor' as CommandMode, label: 'DMX MONITOR', icon: Radio },
      { key: 'dmx_artnet' as CommandMode, label: 'DMX/ARTNET', icon: Wifi },
      { key: 'unreal_status' as CommandMode, label: 'UNREAL', icon: Gamepad2 },
      { key: 'swarm_contract' as CommandMode, label: 'SWARM', icon: FileCode2 },
      { key: 'fxk_light' as CommandMode, label: 'FXK-LIGHT', icon: Gauge },
      { key: 'drone_ops' as CommandMode, label: 'FXK-DRONE', icon: Layers },
    ],
  },
  {
    label: 'SAFETY',
    accent: 'text-red-400',
    icon: Shield,
    modes: [
      { key: 'safety_console' as CommandMode, label: 'SAFETY', icon: Shield },
      { key: 'verification' as CommandMode, label: 'VERIFY', icon: Shield },
      { key: 'continuity' as CommandMode, label: 'CONTINUITY', icon: Zap },
      { key: 'audit_blackbox' as CommandMode, label: 'AUDIT', icon: FileText },
    ],
  },
  {
    label: 'HARDWARE',
    accent: 'text-cyan-400',
    icon: Cpu,
    modes: [
      { key: 'hw_overview' as CommandMode, label: 'HW OVERVIEW', icon: Cpu },
      { key: 'relay_bank' as CommandMode, label: 'RELAY BANK', icon: Activity },
      { key: 'battery_power' as CommandMode, label: 'BATTERY', icon: Zap },
      { key: 'mux_continuity' as CommandMode, label: 'MUX/CONT', icon: Radio },
      { key: 'artnet_monitor' as CommandMode, label: 'ART-NET', icon: Wifi },
      { key: 'readiness' as CommandMode, label: 'READINESS', icon: Shield },
      { key: 'module' as CommandMode, label: 'MODULE', icon: Cpu },
      { key: 'hardware' as CommandMode, label: 'CONNECT', icon: Radio },
      { key: 'field_diag' as CommandMode, label: 'FIELD DIAG', icon: Cpu },
      { key: 'field_test' as CommandMode, label: 'FIELD TEST', icon: Target },
    ],
  },
];

const MOBILE_CATEGORIES = [
  { label: 'Exec', icon: Flame, section: 0 },
  { label: 'Monitor', icon: Activity, section: 1 },
  { label: 'Safety', icon: Shield, section: 2 },
  { label: 'Hardware', icon: Cpu, section: 3 },
];

export default function CommandCenter() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = (searchParams.get('mode') as CommandMode) || 'show_control';
  const [activeMode, setActiveMode] = useState<CommandMode>(initialMode);
  const [swapPhase, setSwapPhase] = useState<'idle' | 'out' | 'in'>('idle');
  const [swapFlash, setSwapFlash] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [modeQuery, setModeQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const initialCategoryIndex = useMemo(() => {
    const idx = MODE_SECTIONS.findIndex(s => s.modes.some(m => m.key === initialMode));
    return idx >= 0 ? idx : 0;
  }, [initialMode]);
  const [mobileCategory, setMobileCategory] = useState(initialCategoryIndex);
  const [isLandscape, setIsLandscape] = useState(false);
  const [bootConsole, setBootConsole] = useState<CommandMode | null>(null);
  const [initialBootDone, setInitialBootDone] = useState(true);
  const isMobile = useIsMobile();
  const fireone = useFireOneHardware();
  const pbus = usePBusHardware();
  const activeEffects = useLiveSfxStore(s => s.activeEffects);
  const isArmed = activeEffects.length > 0;

  // Landscape detection + fullscreen
  useEffect(() => {
    const mql = window.matchMedia('(orientation: landscape)');
    const onChange = () => setIsLandscape(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    if (isMobile && screen.orientation?.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
    // Fullscreen on landscape mobile
    if (isMobile && mql.matches) {
      try { document.documentElement.requestFullscreen?.(); } catch {}
    }
    return () => {
      mql.removeEventListener('change', onChange);
      if (isMobile && screen.orientation?.unlock) {
        screen.orientation.unlock();
      }
      if (document.fullscreenElement) {
        try { document.exitFullscreen?.(); } catch {}
      }
    };
  }, [isMobile]);

  // Sync URL query param → activeMode when navigating from drill-down
  useEffect(() => {
    const modeFromUrl = searchParams.get('mode') as CommandMode | null;
    if (modeFromUrl && modeFromUrl !== activeMode) {
      setActiveMode(modeFromUrl);
    }
  }, [searchParams]);

  const accent = CONSOLE_ACCENTS[activeMode] ?? CONSOLE_ACCENTS.show_control;

  const connectedCount = useMemo(() => {
    let c = 0;
    if (fireone.isConnected) c++;
    if (pbus.isConnected) c += pbus.deviceCount;
    return c;
  }, [fireone.isConnected, pbus.isConnected, pbus.deviceCount]);

  const handleModeChange = useCallback((mode: CommandMode) => {
    if (mode === activeMode || bootConsole) return;
    ambientSound.play('boot');
    // Sync mobile category to target mode's section
    const sectionIdx = MODE_SECTIONS.findIndex(s => s.modes.some(m => m.key === mode));
    if (sectionIdx >= 0) setMobileCategory(sectionIdx);
    // Swap-out current content, then boot new console
    setSwapPhase('out');
    setTimeout(() => {
      setSwapPhase('idle');
      setBootConsole(mode);
    }, 250);
  }, [activeMode, bootConsole]);

  const handleBootComplete = useCallback(() => {
    if (!bootConsole) return;
    if (!initialBootDone) setInitialBootDone(true);
    setActiveMode(bootConsole);
    setSearchParams({ mode: bootConsole }, { replace: true });
    setSwapPhase('in');
    setSwapFlash(true);
    setBootConsole(null);
    setTimeout(() => {
      setSwapPhase('idle');
      setSwapFlash(false);
    }, 400);
  }, [bootConsole, setSearchParams, initialBootDone]);

  // Direct-render for non-fire modes
  const renderDirectPanel = useCallback((mode: CommandMode) => {
    switch (mode) {
      case 'fxk_light': return <MA3ControlPanel fs />;
      case 'drone_ops': return <DroneCommandPanel fs />;
      case 'show_control': return <ShowCommanderPanel fs />;
      case 'module': return <FXKNetPanel fs />;
      case 'hardware': return <UnifiedConnectPanel />;
      case 'dmx_monitor': return <DMXMonitorPanel fs />;
      case 'field_test': return <FieldTestDesktop />;
      case 'verification': return <div className="flex flex-col h-full"><VerificationConsole /><div className="flex-1 overflow-auto"><ShowPlanInspector /></div></div>;
      case 'continuity': return <ContinuityMatrix />;
      case 'sys_overview': return <SystemOverviewConsole />;
      case 'safety_console': return <SafetyConsole />;
      case 'field_diag': return <FieldDiagnosticsConsole />;
      case 'fireone_export': return <FireOneExportConsole />;
      case 'dmx_artnet': return <DMXArtNetConsole />;
      case 'audit_blackbox': return <AuditBlackBoxConsole />;
      case 'cue_validation': return <CueValidationConsole />;
      case 'addressing': return <AddressingConsole />;
      case 'execution_status': return <ExecutionStatusConsole />;
      case 'export_readiness': return <ExportReadinessPanel />;
      case 'state_matrix': return <CurrentStateMatrix />;
      case 'hw_overview': return <HardwareOverview />;
      case 'relay_bank': return <RelayBankMonitor />;
      case 'battery_power': return <BatteryPowerMonitor />;
      case 'mux_continuity': return <MuxContinuityMonitor />;
      case 'artnet_monitor': return <ArtNetDMXMonitor />;
      case 'readiness': return <ReadinessDashboard />;
      case 'manual_compliance': return <ManualComplianceMatrix />;
      case 'unreal_status': return <UnrealIntegrationConsole />;
      case 'swarm_contract': return <SwarmContractInspector />;
      case 'exec_report': return <ExecutiveReportConsole />;
      default: return null;
    }
  }, []);

  // All modes for current mobile category
  const allMobileModes = MODE_SECTIONS[mobileCategory]?.modes ?? MODE_SECTIONS[0].modes;
  const allModes = MODE_SECTIONS.flatMap(s => s.modes);

  // Mission clock
  const [missionClock, setMissionClock] = useState('00:00:00');
  useEffect(() => {
    const start = Date.now();
    const iv = setInterval(() => {
      const e = Date.now() - start;
      const h = Math.floor(e / 3600000);
      const m = Math.floor((e % 3600000) / 60000);
      const s = Math.floor((e % 60000) / 1000);
      setMissionClock(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  // ══════════════════════════════════════════════
  // MOBILE LANDSCAPE — Game-style HUD
  // ══════════════════════════════════════════════
  if (isMobile && isLandscape) {
    const ActiveLogo = CONSOLE_LOGOS[activeMode];
    return (
      <>
      <div className="h-[100dvh] w-screen flex flex-col bg-background overflow-hidden">
        {/* ═══ FF Top HUD — 24px ultra-compact ═══ */}
        <div className="ff-top-hud shrink-0 px-2 relative z-20"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          {/* Accent glow line */}
          <div className="absolute top-0 left-0 right-0 h-[2px]" style={{
            background: `linear-gradient(90deg, transparent, ${accent.color}60, transparent)`,
          }} />
          <div className="flex items-center gap-1.5">
            {ActiveLogo && <ActiveLogo size={16} active />}
            <span className="text-[7px] font-black tracking-[0.2em]" style={{ color: accent.color }}>{accent.label}</span>
          </div>
          <div className="flex items-center gap-2">
            {isArmed && <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" style={{ boxShadow: '0 0 6px hsl(var(--destructive))' }} />}
            <span className="text-[8px] font-bold tabular-nums" style={{ color: 'hsl(32 100% 55%)', textShadow: '0 0 6px hsl(32 100% 50% / 0.3)' }}>{missionClock}</span>
            {/* Signal bars */}
            <div className="ff-signal-bars">
              <div className={cn("bar", connectedCount >= 1 && "active")} />
              <div className={cn("bar", connectedCount >= 2 && "active")} />
              <div className={cn("bar", connectedCount >= 3 && "active")} />
            </div>
          </div>
        </div>

        <div className="flex-1 flex min-h-0">
          {/* ═══ FF Weapon Rail — 40px ═══ */}
          <div className="ff-weapon-rail shrink-0 z-20" style={{ paddingLeft: 'env(safe-area-inset-left)' }}>
            {allModes.map(mode => {
              const isActive = activeMode === mode.key;
              const mAccent = CONSOLE_ACCENTS[mode.key];
              const Logo = CONSOLE_LOGOS[mode.key];
              return (
                <button
                  key={mode.key}
                  onClick={() => handleModeChange(mode.key)}
                  className={cn("ff-weapon-slot w-[32px] h-[32px]", isActive && "active")}
                  style={{
                    '--ff-accent': mAccent?.color,
                    '--ff-accent-glow': mAccent?.glow,
                  } as React.CSSProperties}
                  title={mode.label}
                  aria-label={mode.label}
                  aria-pressed={isActive}
                >
                  {Logo ? <Logo size={18} active={isActive} /> : <mode.icon className="w-3.5 h-3.5" style={{ color: isActive ? mAccent?.color : 'hsl(var(--muted-foreground) / 0.3)' }} />}
                </button>
              );
            })}
          </div>

          {/* ═══ Content Area + Grid Overlay ═══ */}
          <div className={cn(
            "flex-1 overflow-hidden holo-swap-container relative",
            swapPhase === 'out' ? 'swap-out' : swapPhase === 'in' ? 'swap-in' : '',
            swapFlash && 'swap-flash'
          )}>
            {/* Tactical grid */}
            <div className="ff-hud-grid" style={{ '--ff-grid-color': `${accent.color}08` } as React.CSSProperties} />

            {/* HUD brackets — 3px, pulsing */}
            <div className="ff-hud-bracket top-1 left-1 w-5 h-5 border-t-[3px] border-l-[3px]" style={{ borderColor: `${accent.color}40` }} />
            <div className="ff-hud-bracket top-1 right-1 w-5 h-5 border-t-[3px] border-r-[3px]" style={{ borderColor: `${accent.color}40` }} />
            <div className="ff-hud-bracket bottom-1 left-1 w-5 h-5 border-b-[3px] border-l-[3px]" style={{ borderColor: `${accent.color}40` }} />
            <div className="ff-hud-bracket bottom-1 right-1 w-5 h-5 border-b-[3px] border-r-[3px]" style={{ borderColor: `${accent.color}40` }} />

            <Suspense fallback={<PanelLoader />}>
              {isFireMode(activeMode) ? (
                <LiveFiringPanel key={`mobile-landscape-${activeMode}`} initialMode={activeMode} standalone />
              ) : (
                <FullscreenablePanel title={accent.label}>
                  <div className="h-full surface-0">{renderDirectPanel(activeMode)}</div>
                </FullscreenablePanel>
              )}
            </Suspense>

            {/* ═══ Tactical Minimap (bottom-left) ═══ */}
            <TacticalMinimap accentColor={accent.color} width={100} height={80} />

            {/* ═══ FF Quick-Action Bar (floating, bottom-right) ═══ */}
            <div className="ff-quick-actions" role="toolbar" aria-label="Ações rápidas">
              {/* E-STOP */}
              <button
                onClick={() => { useLiveSfxStore.getState().clearAll(); }}
                className="ff-action-ring w-11 h-11"
                aria-label="Parada de emergência: limpar efeitos ativos"
                title="E-STOP"
              >
                <AlertOctagon className="w-4 h-4 text-destructive" aria-hidden="true" />
              </button>
              {/* ARM/SAFE indicator */}
              <div
                role="status"
                aria-live="polite"
                aria-label={isArmed ? 'Sistema armado' : 'Sistema em modo seguro'}
                className={cn(
                  "h-7 px-2.5 rounded-full text-[9px] font-black font-mono tracking-wider border flex items-center transition-all",
                  isArmed
                    ? "bg-destructive/20 border-destructive/40 text-destructive"
                    : "bg-muted/40 border-border/40 text-muted-foreground"
                )}
              >
                {isArmed ? 'ARMED' : 'SAFE'}
              </div>
              {/* Fullscreen */}
              <button
                onClick={() => {
                  if (document.fullscreenElement) { document.exitFullscreen(); }
                  else { document.documentElement.requestFullscreen?.(); }
                }}
                className="w-11 h-11 flex items-center justify-center rounded-full bg-muted/30 border border-border/40"
                aria-label="Alternar tela cheia"
                title="Tela cheia"
              >
                <Maximize className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
      {bootConsole && (
        <ConsoleBootSequence consoleKey={bootConsole} label={CONSOLE_ACCENTS[bootConsole]?.label ?? ''} subtitle={CONSOLE_ACCENTS[bootConsole]?.subtitle ?? ''} accentColor={CONSOLE_ACCENTS[bootConsole]?.color ?? 'hsl(32 100% 50%)'} onComplete={handleBootComplete} />
      )}
      </>
    );
  }

  // ══════════════════════════════════════════════
  // MOBILE PORTRAIT
  // ══════════════════════════════════════════════
  if (isMobile) {
    return (
      <>
      <div className="h-[100dvh] w-screen flex flex-col bg-background overflow-hidden">
        {/* ═══ Military Briefing Bar — edge-to-edge, no frame ═══ */}
        <div
          className={cn(
            "shrink-0 flex items-center justify-between px-3 py-1 relative overflow-hidden",
            isArmed ? "border-b border-destructive/20" : "border-b border-border/10"
          )}
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            background: 'hsl(220 22% 3% / 0.95)',
            backdropFilter: 'blur(32px) saturate(1.8)',
            WebkitBackdropFilter: 'blur(32px) saturate(1.8)',
          }}
        >
          <div className="flex items-center gap-2">
            {(() => { const L = CONSOLE_LOGOS[activeMode]; return L ? <L size={16} active /> : null; })()}
            <div className="ff-signal-bars">
              <div className={cn("bar", connectedCount >= 1 && "active")} />
              <div className={cn("bar", connectedCount >= 2 && "active")} />
              <div className={cn("bar", connectedCount >= 3 && "active")} />
            </div>
          </div>
          <Badge variant="outline" className={cn("text-[7px] h-4 px-2 font-black border font-mono tracking-[0.15em] rounded-sm", accent.badge)}>
            {accent.label}
          </Badge>
          <div className="flex items-center gap-1.5">
            <span className="text-[8px] font-mono font-bold tabular-nums" style={{ color: 'hsl(32 100% 55%)', textShadow: '0 0 4px hsl(32 100% 50% / 0.3)' }}>{missionClock}</span>
            {isArmed && <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" style={{ boxShadow: '0 0 6px hsl(var(--destructive))' }} />}
          </div>
        </div>

        {/* ═══ Loadout Cards — weapon-style selector, edge-to-edge ═══ */}
        <div className="shrink-0 px-1.5 py-0.5">
          <ScrollArea className="w-full">
            <div className="flex gap-1.5 pb-1">
              {allMobileModes.map(mode => {
                const isActive = activeMode === mode.key;
                const mAccent = CONSOLE_ACCENTS[mode.key];
                const Logo = CONSOLE_LOGOS[mode.key];
                return (
                  <button
                    key={mode.key}
                    onClick={() => handleModeChange(mode.key)}
                    className={cn("ff-loadout-card", isActive && "active")}
                    aria-label={mode.label}
                    aria-pressed={isActive}
                    style={{
                      '--ff-accent': mAccent?.color,
                      '--ff-accent-glow': mAccent?.glow,
                    } as React.CSSProperties}
                  >
                    {Logo ? <Logo size={24} active={isActive} /> : <mode.icon className="w-5 h-5" aria-hidden="true" style={{ color: isActive ? mAccent?.color : 'hsl(var(--muted-foreground) / 0.7)' }} />}
                    <span aria-hidden="true" className={cn(
                      "text-[9px] font-mono font-bold tracking-wider uppercase mt-0.5",
                      isActive ? "text-foreground" : "text-muted-foreground"
                    )}>
                      {mode.label}
                    </span>
                  </button>
                );
              })}
              {/* Field Test Quick Access — always visible */}
              <button
                onClick={() => navigate('/field-test')}
                className="ff-loadout-card shrink-0"
                style={{
                  '--ff-accent': 'hsl(0 85% 48%)',
                  '--ff-accent-glow': 'hsl(0 85% 48% / 0.1)',
                } as React.CSSProperties}
              >
                <Target className="w-5 h-5" style={{ color: 'hsl(0 85% 48%)' }} />
                <span className="text-[7px] font-mono font-bold tracking-wider uppercase mt-0.5 text-muted-foreground/40">
                  FIELD TEST
                </span>
              </button>
              {/* Pyro Module shortcut — always visible */}
              {mobileCategory !== 0 && (
                <button
                  onClick={() => {
                    setMobileCategory(0);
                    handleModeChange('pyro_fire' as CommandMode);
                  }}
                  className="ff-loadout-card shrink-0"
                  style={{
                    '--ff-accent': 'hsl(0 85% 48%)',
                    '--ff-accent-glow': 'hsl(0 85% 48% / 0.1)',
                  } as React.CSSProperties}
                >
                  <Flame className="w-5 h-5" style={{ color: 'hsl(0 85% 48% / 0.5)' }} />
                  <span className="text-[7px] font-mono font-bold tracking-wider uppercase mt-0.5 text-muted-foreground/40">
                    FXK-PYRO
                  </span>
                </button>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Content — full bleed */}
        <div className="flex-1 overflow-hidden min-h-0" style={{ paddingBottom: '64px' }}>
          <Suspense fallback={<PanelLoader />}>
            {isFireMode(activeMode) ? (
              <LiveFiringPanel key={`mobile-portrait-${activeMode}`} initialMode={activeMode} standalone />
            ) : (
              <ScrollArea className="h-full">
                <div className="h-full surface-0">{renderDirectPanel(activeMode)}</div>
              </ScrollArea>
            )}
          </Suspense>
        </div>

        {/* ═══ Floating Bottom Nav — game hex-category style ═══ */}
        <div
          className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <nav
            aria-label="Categorias de consoles"
            className="pointer-events-auto mx-2 mb-1 rounded-2xl px-1 py-1 flex items-center justify-around"
            style={{
              background: 'hsl(220 22% 3% / 0.9)',
              backdropFilter: 'blur(32px) saturate(1.8)',
              WebkitBackdropFilter: 'blur(32px) saturate(1.8)',
              border: '1px solid hsl(var(--primary) / 0.06)',
              boxShadow: '0 8px 32px hsl(0 0% 0% / 0.5)',
            }}
          >
            <div role="tablist" aria-label="Categorias" className="flex items-center justify-around w-full">
            {MOBILE_CATEGORIES.map((cat, idx) => {
              const isActive = mobileCategory === idx;
              const Icon = cat.icon;
              const sectionModes = MODE_SECTIONS[idx]?.modes ?? [];
              return (
                <button
                  key={cat.label}
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`${cat.label} — ${sectionModes.length} consoles`}
                  onClick={() => setMobileCategory(idx)}
                  className={cn("ff-hex-category active:scale-90 min-h-11 min-w-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-xl", isActive && "active")}
                >
                  <div className={cn(
                    "w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all",
                    isActive
                      ? "border-primary/40 bg-primary/10"
                      : "border-muted-foreground/10 bg-muted/20"
                  )} style={isActive ? {
                    boxShadow: '0 0 10px hsl(var(--primary) / 0.3)',
                  } : undefined}>
                    <Icon aria-hidden="true" className={cn("w-4 h-4 transition-colors", isActive ? "text-primary" : "text-muted-foreground")} />
                  </div>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    <span className={cn("text-[9px] font-bold font-mono tracking-[0.15em] uppercase", isActive ? "text-primary" : "text-muted-foreground")}>
                      {cat.label}
                    </span>
                    <span className={cn("text-[8px] font-mono tabular-nums", isActive ? "text-primary/70" : "text-muted-foreground/60")}>
                      {sectionModes.length}
                    </span>
                  </div>
                </button>
              );
            })}
            </div>
          </nav>
        </div>
      </div>
      {bootConsole && (
        <ConsoleBootSequence consoleKey={bootConsole} label={CONSOLE_ACCENTS[bootConsole]?.label ?? ''} subtitle={CONSOLE_ACCENTS[bootConsole]?.subtitle ?? ''} accentColor={CONSOLE_ACCENTS[bootConsole]?.color ?? 'hsl(32 100% 50%)'} onComplete={handleBootComplete} />
      )}
      </>
    );
  }

  // ══════════════════════════════════════════════
  // DESKTOP LAYOUT
  // ══════════════════════════════════════════════
  const isNativeFireConsole = isFireMode(activeMode);

  return (
    <div className={cn("h-full flex overflow-hidden", !isNativeFireConsole && "pb-14")}>
      {/* Sidebar — Apple glassmorphism dock */}
      <div
        className={cn(
          "shrink-0 flex flex-col transition-all duration-500 ease-expo-out",
          sidebarCollapsed ? "w-[56px]" : "w-56"
        )}
        style={{
          background: 'rgba(8, 10, 14, 0.85)',
          backdropFilter: 'blur(48px) saturate(1.8)',
          WebkitBackdropFilter: 'blur(48px) saturate(1.8)',
          borderRight: '1px solid rgba(255, 255, 255, 0.04)',
        }}
      >
        {/* Status Header — frosted glass card */}
        {isNativeFireConsole ? (
          <div className="px-2.5 pt-3 pb-1.5">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="w-full h-9 rounded-lg border border-border/10 bg-background/40 hover:border-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 transition-all active:scale-[0.97] flex items-center justify-center"
              aria-label={sidebarCollapsed ? 'Expandir navegação de consoles' : 'Recolher navegação de consoles'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expandir navegação' : 'Recolher navegação'}
            >
              <Menu className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="px-2.5 pt-3 pb-2">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={sidebarCollapsed ? 'Expandir navegação de consoles' : 'Recolher navegação de consoles'}
              aria-expanded={!sidebarCollapsed}
              className={cn(
                "w-full rounded-lg border transition-all duration-500 ease-expo-out",
                "hover:border-primary/15 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                sidebarCollapsed ? "p-2.5" : "px-3.5 py-2.5"
              )}
              style={{
                background: `linear-gradient(135deg, ${accent.glow}, hsl(220 22% 6% / 0.6))`,
                borderColor: accent.color + '12',
                boxShadow: `0 2px 12px ${accent.color}08, inset 0 1px 0 hsl(0 0% 100% / 0.03)`,
              }}
            >
              {sidebarCollapsed ? (
                <div className="flex flex-col items-center gap-1.5">
                  <div className="h-2 w-2 rounded-full transition-all duration-300" style={{
                    backgroundColor: connectedCount > 0 ? accent.color : 'hsl(var(--muted-foreground) / 0.2)',
                    boxShadow: connectedCount > 0 ? `0 0 8px ${accent.color}60` : 'none',
                  }} />
                  <span className="text-[7px] font-mono text-muted-foreground/60 font-bold">{connectedCount}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <div className="h-2.5 w-2.5 rounded-full shrink-0 transition-all duration-300" style={{
                    backgroundColor: connectedCount > 0 ? accent.color : 'hsl(var(--muted-foreground) / 0.2)',
                    boxShadow: connectedCount > 0 ? `0 0 10px ${accent.color}50` : 'none',
                  }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-bold text-foreground font-mono tracking-[0.2em] truncate">FXK COMMAND</p>
                    <p className="text-[9px] text-muted-foreground font-mono tracking-wider">{connectedCount} LINKS ACTIVE</p>
                  </div>
                </div>
              )}
            </button>
          </div>
        )}

        {/* Search — filter consoles by label */}
        {!sidebarCollapsed && (
          <div className="px-2.5 pb-2">
            <label htmlFor="cmd-search" className="sr-only">Buscar console</label>
            <div className="relative">
              <Search aria-hidden="true" className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              <input
                id="cmd-search"
                ref={searchInputRef}
                type="search"
                inputMode="search"
                value={modeQuery}
                onChange={(e) => setModeQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { setModeQuery(''); (e.target as HTMLInputElement).blur(); } }}
                placeholder="Buscar console…"
                aria-label="Buscar console pelo nome"
                className="w-full h-8 pl-7 pr-7 rounded-md text-[11px] font-mono bg-background/60 border border-border/40 text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              />
              {modeQuery && (
                <button
                  type="button"
                  onClick={() => { setModeQuery(''); searchInputRef.current?.focus(); }}
                  aria-label="Limpar busca"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Mode List — Apple-style selection indicators */}
        <ScrollArea className="flex-1 px-1.5">
          <nav aria-label="Consoles do Command Center">
            {(() => {
              const q = modeQuery.trim().toLowerCase();
              const filtered = MODE_SECTIONS
                .map(s => ({ ...s, modes: q ? s.modes.filter(m => m.label.toLowerCase().includes(q)) : s.modes }))
                .filter(s => s.modes.length > 0);
              if (filtered.length === 0) {
                return (
                  <p role="status" className="px-3 py-4 text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                    Nenhum console para “{modeQuery}”.
                  </p>
                );
              }
              return (
                <div className="space-y-4 pb-3">
                  {filtered.map(section => (
                    <section key={section.label} aria-labelledby={`sec-${section.label}`}>
                      {!sidebarCollapsed && (
                        <div className="flex items-center gap-2 px-2.5 mb-1.5">
                          <h2 id={`sec-${section.label}`} className={cn("text-[10px] font-bold tracking-[0.25em] font-mono shrink-0 m-0", section.accent)}>
                            {section.label}
                          </h2>
                          <div className="h-[1px] flex-1" aria-hidden="true" style={{ background: 'linear-gradient(90deg, hsl(var(--primary) / 0.2), transparent)' }} />
                        </div>
                      )}
                      <ul className="space-y-0.5 list-none m-0 p-0">
                        {section.modes.map(mode => {
                          const isActive = activeMode === mode.key;
                          const mAccent = CONSOLE_ACCENTS[mode.key];
                          const Logo = CONSOLE_LOGOS[mode.key];
                          return (
                            <li key={mode.key}>
                              <button
                                onClick={() => handleModeChange(mode.key)}
                                aria-label={mode.label}
                                aria-current={isActive ? 'page' : undefined}
                                className={cn(
                                  "w-full flex items-center gap-2.5 rounded-lg transition-all duration-300 ease-expo-out relative group",
                                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                                  sidebarCollapsed ? "justify-center p-2.5 min-h-11" : "px-3 py-2.5 min-h-[44px]",
                                  isActive
                                    ? "text-foreground"
                                    : "text-muted-foreground hover:text-foreground active:scale-[0.97]"
                                )}
                                style={isActive ? {
                                  background: `linear-gradient(135deg, ${mAccent?.glow}, ${mAccent?.color}05)`,
                                  boxShadow: `0 0 20px ${mAccent?.color}08, inset 0 1px 0 hsl(0 0% 100% / 0.03)`,
                                } : undefined}
                                title={sidebarCollapsed ? mode.label : undefined}
                              >
                                {isActive && (
                                  <div aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full transition-all duration-500" style={{
                                    backgroundColor: mAccent?.color,
                                    boxShadow: `0 0 8px ${mAccent?.color}60`,
                                  }} />
                                )}
                                {!isActive && (
                                  <div aria-hidden="true" className="absolute inset-0 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                                    style={{ background: `linear-gradient(135deg, ${mAccent?.glow}50, transparent)` }} />
                                )}
                                <div className="relative z-10 flex items-center gap-2.5 w-full">
                                  {Logo
                                    ? <Logo size={sidebarCollapsed ? 24 : 20} active={isActive} />
                                    : <mode.icon aria-hidden="true" className={cn("shrink-0", sidebarCollapsed ? "w-5 h-5" : "w-4 h-4")} />
                                  }
                                  {!sidebarCollapsed && (
                                    <span className="text-[11px] font-bold truncate font-mono tracking-wider uppercase">{mode.label}</span>
                                  )}
                                  {!sidebarCollapsed && isActive && (
                                    <div aria-hidden="true" className="ml-auto h-1.5 w-1.5 rounded-full animate-pulse shrink-0" style={{
                                      backgroundColor: mAccent?.color,
                                      boxShadow: `0 0 6px ${mAccent?.color}`,
                                    }} />
                                  )}
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              );
            })()}
          </nav>
        </ScrollArea>

        {/* Safety Footer — frosted glass */}
        <div className="p-2.5 border-t" style={{ borderColor: 'hsl(var(--primary) / 0.04)' }}>
          <SidebarStatusWidget collapsed={sidebarCollapsed} />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* BR2049 Scanline overlay */}
        <div className="absolute inset-0 pointer-events-none z-[1] opacity-[0.03]" style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.03) 2px, rgba(255,255,255,0.03) 4px)',
          mixBlendMode: 'overlay',
        }} />
        {/* Horizontal sweep scanline */}
        <div className="absolute inset-0 pointer-events-none z-[2] opacity-[0.04]" style={{
          background: 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.06) 50%, transparent 100%)',
          backgroundSize: '100% 6px',
          animation: 'scanlineSweep 8s linear infinite',
        }} />

        {!isNativeFireConsole && (
          <div
            className="h-12 shrink-0 flex items-center justify-between px-5 border-b relative overflow-hidden"
            style={{
              background: 'rgba(8, 10, 14, 0.92)',
              backdropFilter: 'blur(48px) saturate(1.8)',
              WebkitBackdropFilter: 'blur(48px) saturate(1.8)',
              borderColor: 'rgba(255, 255, 255, 0.04)',
            }}
          >
            <div className="absolute bottom-0 left-0 right-0 h-[2px]" style={{
              background: `linear-gradient(90deg, ${accent.color}40, ${accent.color}10 40%, transparent 70%)`,
              boxShadow: `0 0 12px ${accent.color}15`,
            }} />
            <div className="absolute top-1 left-2 w-4 h-4 pointer-events-none" style={{
              borderLeft: `2px solid ${accent.color}30`,
              borderTop: `2px solid ${accent.color}30`,
            }} />
            <div className="absolute top-1 right-2 w-4 h-4 pointer-events-none" style={{
              borderRight: `2px solid ${accent.color}30`,
              borderTop: `2px solid ${accent.color}30`,
            }} />

            <div className="flex items-center gap-3">
              {(() => { const L = CONSOLE_LOGOS[activeMode]; return L ? <L size={26} active /> : null; })()}
              <Badge variant="outline" className={cn("text-[10px] h-6 px-2.5 font-black border font-mono tracking-[0.15em] rounded-md", accent.badge)}>
                {accent.label}
              </Badge>
              <div className="h-4 w-[1px] rounded-full" style={{ background: 'hsl(var(--primary) / 0.18)' }} />
              <span className="text-[10px] text-muted-foreground font-mono tracking-[0.12em] uppercase">
                {accent.subtitle}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <StatusChips />
              <div className="h-4 w-[1px] rounded-full" style={{ background: 'hsl(var(--primary) / 0.18)' }} />
              <span className="text-[11px] font-mono font-bold tabular-nums" style={{ color: 'hsl(32 100% 62%)', textShadow: '0 0 8px hsl(32 100% 50% / 0.35)' }}>{missionClock}</span>
              {connectedCount > 0 && (
                <Badge variant="outline" className="text-[10px] h-6 px-2 border-primary/30 text-primary font-mono font-bold tracking-wider rounded-md">
                  {connectedCount} ONLINE
                </Badge>
              )}
            </div>
          </div>
        )}

        {/* Safety Summary Bar — always visible */}
        {!isNativeFireConsole && (
          <Suspense fallback={null}><SafetySummaryBar /></Suspense>
        )}

        {/* Content with ambient console glow */}
        <div
          className={cn(
            "flex-1 overflow-hidden holo-swap-container relative",
            swapPhase === 'out' ? 'swap-out' : swapPhase === 'in' ? 'swap-in' : '',
            swapFlash && 'swap-flash'
          )}
          style={{
            background: `radial-gradient(ellipse at 20% 0%, ${accent.glow} 0%, transparent 60%)`,
          }}
        >
          {!isNativeFireConsole && (
            <>
              <div className="absolute top-2 left-3 w-5 h-5 pointer-events-none z-[3]" style={{
                borderLeft: `1px solid ${accent.color}18`,
                borderTop: `1px solid ${accent.color}18`,
              }} />
              <div className="absolute top-2 right-3 w-5 h-5 pointer-events-none z-[3]" style={{
                borderRight: `1px solid ${accent.color}18`,
                borderTop: `1px solid ${accent.color}18`,
              }} />
              <div className="absolute bottom-2 left-3 w-5 h-5 pointer-events-none z-[3]" style={{
                borderLeft: `1px solid ${accent.color}18`,
                borderBottom: `1px solid ${accent.color}18`,
              }} />
              <div className="absolute bottom-2 right-3 w-5 h-5 pointer-events-none z-[3]" style={{
                borderRight: `1px solid ${accent.color}18`,
                borderBottom: `1px solid ${accent.color}18`,
              }} />
            </>
          )}

          <Suspense fallback={<PanelLoader />}>
            {isNativeFireConsole ? (
              <LiveFiringPanel key={`desktop-${activeMode}`} initialMode={activeMode} standalone />
            ) : (
              <FullscreenablePanel title={accent.label}>
                <ScrollArea className="h-full">
                  <div className="h-full surface-0">{renderDirectPanel(activeMode)}</div>
                </ScrollArea>
              </FullscreenablePanel>
            )}
          </Suspense>
        </div>
      </div>
      {/* Boot Sequence Overlay */}
      {bootConsole && (
        <ConsoleBootSequence
          consoleKey={bootConsole}
          label={CONSOLE_ACCENTS[bootConsole]?.label ?? ''}
          subtitle={CONSOLE_ACCENTS[bootConsole]?.subtitle ?? ''}
          accentColor={CONSOLE_ACCENTS[bootConsole]?.color ?? 'hsl(32 100% 50%)'}
          onComplete={handleBootComplete}
        />
      )}
    </div>
  );
}
