import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { Suspense, lazy } from "react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";

// Heavy shells / pages — lazy so they never block first paint.
// MainLayout pulls SidebarProvider, ambient sound, dock & sidebar; Auth pulls
// the auth UI; NotFound is rarely hit; PageTransitionOverlay is purely cosmetic.
const MainLayout = lazy(() => import("@/layouts/MainLayout"));
const Auth = lazy(() => import("@/pages/Auth"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const PageTransitionOverlay = lazy(() => import("@/components/ui/PageTransitionOverlay"));

// Use HashRouter in Electron (file:// protocol); BrowserRouter on web.
const AppRouter = (window as any).electronBridge ? HashRouter : BrowserRouter;

// ── Protected pages (require auth) ───────────────────────────────────────────
const Index = lazy(() => import("./pages/Index"));
const SkyCanvas = lazy(() => import("./pages/SkyCanvas"));
const Office = lazy(() => import("./pages/Office"));
const CommandCenter = lazy(() => import("./pages/CommandCenter"));
const Strategy = lazy(() => import("./pages/Strategy"));
const Settings = lazy(() => import("./pages/Settings"));
const NetworkSettings = lazy(() => import("./pages/NetworkSettings"));
const ShowTestSimulator = lazy(() => import("./pages/ShowTestSimulator"));
const PCBViewer = lazy(() => import("./pages/PCBViewer"));
const FieldOps = lazy(() => import("./pages/FieldOps"));
const AIBuilder = lazy(() => import("./pages/AIBuilder"));
const TrainingCenter = lazy(() => import("./pages/TrainingCenter"));
const VideoEditor = lazy(() => import("./pages/VideoEditor"));
const DevIndex = lazy(() => import("./pages/dev/DevIndex"));
const Create = lazy(() => import("./pages/Create"));
const CreateBlank = lazy(() => import("./pages/create/CreateBlank"));
const CreateTemplate = lazy(() => import("./pages/create/CreateTemplate"));
const CreateGenerate = lazy(() => import("./pages/create/CreateGenerate"));

// ── Dev sub-pages (protected) ─────────────────────────────────────────────────
const DevAddressing = lazy(() => import("./pages/dev/Addressing"));
const DevBlackBox = lazy(() => import("./pages/dev/BlackBoxInspector"));
const DevCueConflicts = lazy(() => import("./pages/dev/CueConflicts"));
const DevDesignSystem = lazy(() => import("./pages/dev/DesignSystemShowcase"));
const DevEditorShell = lazy(() => import("./pages/dev/EditorShellPreview"));
const DevEffects = lazy(() => import("./pages/dev/EffectsLibraries"));
const DevFXK16Hub = lazy(() => import("./pages/dev/FXK16Hub"));
const DevFXK32QHub = lazy(() => import("./pages/dev/FXK32QHub"));
const DevGoldenShows = lazy(() => import("./pages/dev/GoldenShows"));
const DevModules = lazy(() => import("./pages/dev/ModuleRoster"));
const DevPerfBench = lazy(() => import("./pages/dev/PerfBench"));
const DevReadinessAudit = lazy(() => import("./pages/dev/ReadinessAudit"));
const DevSkyCanvasLab = lazy(() => import("./pages/dev/SkyCanvasLab"));

// ── Public pages (no auth required) ──────────────────────────────────────────
const Landing = lazy(() => import("./pages/Landing"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Comercial = lazy(() => import("./pages/Comercial"));
const PitchUS = lazy(() => import("./pages/PitchUS"));
const Manifesto = lazy(() => import("./pages/Manifesto"));
const PlatformStatus = lazy(() => import("./pages/PlatformStatus"));
const Install = lazy(() => import("./pages/Install"));
const IOSReadiness = lazy(() => import("./pages/IOSReadiness"));
const CheckoutSuccess = lazy(() => import("./pages/CheckoutSuccess"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));
const RealDiscoveryProbe = lazy(() => import("./pages/RealDiscoveryProbe"));
const FestivalStageDemo = lazy(() => import("./pages/FestivalStageDemo"));

// ── Legal pages ───────────────────────────────────────────────────────────────
const LegalTerms = lazy(() => import("./pages/legal/Terms"));
const LegalPrivacy = lazy(() => import("./pages/legal/Privacy"));
const LegalRefund = lazy(() => import("./pages/legal/Refund"));

// ── Pairing / hardware wizards (standalone, no main layout) ──────────────────
const PairingTwoWire = lazy(() => import("./pages/PairingTwoWire"));
const UsbPairingWizard = lazy(() => import("./pages/UsbPairingWizard"));
const BlePairingWizard = lazy(() => import("./pages/BlePairingWizard"));
const PairingWizard = lazy(() => import("./pages/PairingWizard"));
const FireOneXL4PairingWizard = lazy(() => import("./pages/FireOneXL4PairingWizard"));

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-[100dvh] w-full flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  return user ? <>{children}</> : <Navigate to="/auth" replace />;
}

function AuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/" replace /> : <>{children}</>;
}

const Fallback = () => (
  <div className="min-h-[100dvh] w-full flex items-center justify-center bg-background">
    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
  </div>
);

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <AppRouter>
            {/* PageTransitionOverlay is purely cosmetic — defer to after first route mount */}
            <Suspense fallback={<Fallback />}>
              <PageTransitionOverlay />
              <Routes>
                {/* ── Auth ──────────────────────────────────────────────────── */}
                <Route path="/auth" element={<AuthRoute><Auth /></AuthRoute>} />

                {/* ── Public marketing & info pages ─────────────────────────── */}
                <Route path="/landing" element={<Landing />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/comercial" element={<Comercial />} />
                <Route path="/pitch/us" element={<PitchUS />} />
                <Route path="/manifesto" element={<Manifesto />} />
                <Route path="/platform-status" element={<PlatformStatus />} />
                <Route path="/install" element={<Install />} />
                <Route path="/ios-readiness" element={<IOSReadiness />} />
                <Route path="/checkout-success" element={<CheckoutSuccess />} />
                <Route path="/unsubscribe" element={<Unsubscribe />} />
                <Route path="/real-discovery" element={<RealDiscoveryProbe />} />
                <Route path="/festival-demo" element={<FestivalStageDemo />} />

                {/* ── Legal ─────────────────────────────────────────────────── */}
                <Route path="/legal/terms" element={<LegalTerms />} />
                <Route path="/legal/privacy" element={<LegalPrivacy />} />
                <Route path="/legal/refund" element={<LegalRefund />} />

                {/* ── Hardware pairing wizards (standalone, no auth required) ── */}
                <Route path="/pairing/usb" element={<UsbPairingWizard />} />
                <Route path="/pairing/ble" element={<BlePairingWizard />} />
                <Route path="/pairing/xl4" element={<FireOneXL4PairingWizard />} />
                <Route path="/pairing/wizard" element={<PairingWizard />} />
                <Route path="/pairing/two-wire" element={<PairingTwoWire />} />

                {/* ── Legacy / alias redirects ─────────────────────────────────── */}
                <Route path="/studio" element={<Navigate to="/skycanvas" replace />} />
                <Route path="/editor" element={<Navigate to="/skycanvas" replace />} />
                <Route path="/field-test" element={<Navigate to="/field-ops" replace />} />
                <Route path="/pairing" element={<Navigate to="/pairing/usb" replace />} />
                <Route path="/pairing/m1" element={<Navigate to="/pairing/ble" replace />} />
                <Route path="/training" element={<Navigate to="/training/center" replace />} />
                <Route path="/ai-choreography" element={<Navigate to="/ai-builder" replace />} />
                <Route path="/swarmgpt" element={<Navigate to="/ai-builder" replace />} />
                <Route path="/editor-ds" element={<Navigate to="/dev/design-system" replace />} />
                <Route path="/admin" element={<Navigate to="/settings" replace />} />

                {/* ── Protected app shell ─────────────────────────────────────── */}
                <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
                  <Route path="/" element={<Index />} />
                  <Route path="/skycanvas" element={<SkyCanvas />} />
                  <Route path="/office" element={<Office />} />
                  <Route path="/command" element={<CommandCenter />} />
                  <Route path="/strategy" element={<Strategy />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/network-settings" element={<NetworkSettings />} />
                  <Route path="/ai-builder" element={<AIBuilder />} />
                  <Route path="/training/center" element={<TrainingCenter />} />
                  <Route path="/field-ops" element={<FieldOps />} />
                  <Route path="/show-test" element={<ShowTestSimulator />} />
                  <Route path="/pcb-viewer" element={<PCBViewer />} />
                  <Route path="/video-editor" element={<VideoEditor />} />
                  <Route path="/create" element={<Create />} />
                  <Route path="/create/blank" element={<CreateBlank />} />
                  <Route path="/create/template" element={<CreateTemplate />} />
                  <Route path="/create/generate" element={<CreateGenerate />} />
                  <Route path="/dev" element={<DevIndex />} />
                  <Route path="/dev/addressing" element={<DevAddressing />} />
                  <Route path="/dev/blackbox" element={<DevBlackBox />} />
                  <Route path="/dev/cue-conflicts" element={<DevCueConflicts />} />
                  <Route path="/dev/design-system" element={<DevDesignSystem />} />
                  <Route path="/dev/editor-shell" element={<DevEditorShell />} />
                  <Route path="/dev/effects" element={<DevEffects />} />
                  <Route path="/dev/fxk16" element={<DevFXK16Hub />} />
                  <Route path="/dev/fxk32q" element={<DevFXK32QHub />} />
                  <Route path="/dev/golden-shows" element={<DevGoldenShows />} />
                  <Route path="/dev/modules" element={<DevModules />} />
                  <Route path="/dev/perf" element={<DevPerfBench />} />
                  <Route path="/dev/readiness-audit" element={<DevReadinessAudit />} />
                  <Route path="/dev/real-discovery" element={<RealDiscoveryProbe />} />
                  <Route path="/dev/skycanvas-lab" element={<DevSkyCanvasLab />} />
                </Route>

                {/* ── 404 catch-all ────────────────────────────────────────────── */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </AppRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
