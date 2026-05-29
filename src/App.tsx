import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { Suspense } from "react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";

// Use HashRouter in Electron (file:// protocol); BrowserRouter on web.
const AppRouter = (window as any).electronBridge ? HashRouter : BrowserRouter;

// Lazy-loaded — keep initial JS bundle minimal (only providers + router shell).
const MainLayout = lazyWithRetry(() => import("@/layouts/MainLayout"));
const PageTransitionOverlay = lazyWithRetry(() => import("@/components/ui/PageTransitionOverlay"));
const Auth = lazyWithRetry(() => import("./pages/Auth"));
const NotFound = lazyWithRetry(() => import("./pages/NotFound"));
const Index = lazyWithRetry(() => import("./pages/Index"));
const PCBViewer = lazyWithRetry(() => import("./pages/PCBViewer"));
const CommandCenter = lazyWithRetry(() => import("./pages/CommandCenter"));
const ShowTestSimulator = lazyWithRetry(() => import("./pages/ShowTestSimulator"));
const Settings = lazyWithRetry(() => import("./pages/Settings"));
const FestivalStageDemo = lazyWithRetry(() => import("./pages/FestivalStageDemo"));
const PairingTwoWire = lazyWithRetry(() => import("./pages/PairingTwoWire"));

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
            <Suspense fallback={null}>
              <PageTransitionOverlay />
            </Suspense>
            <Suspense fallback={<Fallback />}>
              <Routes>
                <Route path="/auth" element={<AuthRoute><Auth /></AuthRoute>} />
                <Route path="/festival-demo" element={<FestivalStageDemo />} />
                <Route path="/pairing/two-wire" element={<PairingTwoWire />} />
                <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
                  <Route path="/" element={<Index />} />
                  <Route path="/editor" element={<Index />} />
                  <Route path="/command" element={<CommandCenter />} />
                  <Route path="/show-test" element={<ShowTestSimulator />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/pcb-viewer" element={<PCBViewer />} />
                </Route>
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
