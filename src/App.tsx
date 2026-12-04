import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { HelmetProvider } from "react-helmet-async";
import { lazy, Suspense } from "react";
const MainLayout = lazy(() => import("@/layouts/MainLayout"));
import PageTransitionOverlay from "@/components/ui/PageTransitionOverlay";
import { RequireSubscription } from "@/components/RequireSubscription";
const Auth = lazy(() => import("./pages/Auth"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
import NotFound from "./pages/NotFound";

// Use HashRouter in Electron (file:// protocol); BrowserRouter on web.
const AppRouter = (window as any).electronBridge ? HashRouter : BrowserRouter;

// Lazy-loaded pages
const Index = lazy(() => import("./pages/Index"));
const Landing = lazy(() => import("./pages/Landing"));
const PCBViewer = lazy(() => import("./pages/PCBViewer"));
const CommandCenter = lazy(() => import("./pages/CommandCenter"));
const ShowTestSimulator = lazy(() => import("./pages/ShowTestSimulator"));
const Settings = lazy(() => import("./pages/Settings"));
const FestivalStageDemo = lazy(() => import("./pages/FestivalStageDemo"));
const PairingTwoWire = lazy(() => import("./pages/PairingTwoWire"));
const FieldTest = lazy(() => import("./pages/FieldTest"));
const DevDmxUsbMobile = lazy(() => import("./pages/DevDmxUsbMobile"));
const DevBenchEStop = lazy(() => import("./pages/DevBenchEStop"));
const PairingFXK32Q = lazy(() => import("./pages/PairingFXK32Q"));
const OfflineFire = lazy(() => import("./pages/OfflineFire"));
const DevDmxArtNetContinuity = lazy(() => import("./pages/DevDmxArtNetContinuity"));
const DevFxkDmxTestAll = lazy(() => import("./pages/DevFxkDmxTestAll"));
const DevDroneLightTest = lazy(() => import("./pages/DevDroneLightTest"));
const DevBurstLab = lazy(() => import("./pages/DevBurstLab"));
const DevDroneColorVerify = lazy(() => import("./pages/DevDroneColorVerify"));
const Pricing = lazy(() => import("./pages/Pricing"));
const AiCredits = lazy(() => import("./pages/AiCredits"));
const Billing = lazy(() => import("./pages/Billing"));
const Terms = lazy(() => import("./pages/legal/Terms"));
const Refund = lazy(() => import("./pages/legal/Refund"));
const Privacy = lazy(() => import("./pages/legal/Privacy"));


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
  if (user) return <>{children}</>;
  const next = window.location.pathname + window.location.search;
  return <Navigate to={`/auth?next=${encodeURIComponent(next)}`} replace />;
}

function safeNext(): string {
  const stored = sessionStorage.getItem("fxk.auth.next");
  if (stored) sessionStorage.removeItem("fxk.auth.next");
  const n = new URLSearchParams(window.location.search).get("next") ?? stored;
  return n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/auth") ? n : "/editor";
}

function AuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Fallback />;
  return user ? <Navigate to={safeNext()} replace /> : <>{children}</>;
}

const Fallback = () => (
  <div className="min-h-[100dvh] w-full flex items-center justify-center bg-background">
    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
  </div>
);

function App() {
  return (
    <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <AppRouter>
            <PageTransitionOverlay />
            <Suspense fallback={<Fallback />}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/auth" element={<AuthRoute><Auth /></AuthRoute>} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/festival-demo" element={<FestivalStageDemo />} />
                <Route path="/pairing/two-wire" element={<PairingTwoWire />} />
                <Route path="/pairing/fxk32q" element={<PairingFXK32Q />} />
                {/* Public legal + pricing */}
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/ai-credits" element={<AiCredits />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/refund" element={<Refund />} />
                <Route path="/privacy" element={<Privacy />} />
                {/* Paid: real fire */}
                <Route path="/offline-fire" element={
                  <ProtectedRoute>
                    <RequireSubscription feature="real_fire"><OfflineFire /></RequireSubscription>
                  </ProtectedRoute>
                } />
                <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
                  <Route path="/editor" element={<Index />} />
                  <Route path="/command" element={<CommandCenter />} />
                  <Route path="/show-test" element={<ShowTestSimulator />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/billing" element={<Billing />} />
                  <Route path="/pcb-viewer" element={<PCBViewer />} />
                  <Route path="/field-test" element={<FieldTest />} />
                  <Route path="/dev/dmx-usb-mobile" element={<DevDmxUsbMobile />} />
                  <Route path="/dev/bench-e-stop" element={<DevBenchEStop />} />
                  <Route path="/dev/dmx-artnet-continuity" element={<DevDmxArtNetContinuity />} />
                  <Route path="/dev/fxk-dmx-test-all" element={<DevFxkDmxTestAll />} />
                  <Route path="/dev/drone-light-test" element={<DevDroneLightTest />} />
                  <Route path="/dev/burst-lab" element={<DevBurstLab />} />
                  <Route path="/dev/drone-color-verify" element={<DevDroneColorVerify />} />

                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </AppRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;
