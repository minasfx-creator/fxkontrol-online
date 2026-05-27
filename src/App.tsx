import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { lazy, Suspense } from "react";
import MainLayout from "@/layouts/MainLayout";
import PageTransitionOverlay from "@/components/ui/PageTransitionOverlay";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";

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
            <PageTransitionOverlay />
            <Suspense fallback={<Fallback />}>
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

                {/* ── Legacy redirects ────────────────────────────────────────── */}
                <Route path="/studio" element={<Navigate to="/skycanvas" replace />} />
                <Route path="/editor" element={<Navigate to="/skycanvas" replace />} />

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
                  <Route path="/dev" element={<DevIndex />} />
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
