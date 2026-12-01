import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";
import { WalletProvider } from "@/wallet/WalletProvider";
import Landing from "./landing/Landing";

// The landing page loads first; the rest (charts, QR scanner, QR drawing) load when visited.
const Sites = lazy(() => import("./pages/Sites"));
const Console = lazy(() => import("./pages/Console"));
const CenterPortal = lazy(() => import("./pages/CenterPortal"));
const CertificatePage = lazy(() => import("./pages/CertificatePage"));
const Legal = lazy(() => import("./pages/Legal"));
const Multisig = lazy(() => import("./pages/Multisig"));
const RecyclingPage = lazy(() => import("./pages/RecyclingPage"));
const ContainerScreen = lazy(() => import("./pages/ContainerScreen"));
const Guide = lazy(() => import("./pages/Guide"));
const RequestForm = lazy(() => import("./pages/RequestForm"));
const NotFound = lazy(() => import("./pages/NotFound"));
const SignIn = lazy(() => import("./pages/SignIn"));

const PageLoading = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="h-10 w-10 animate-spin text-eco-emerald" aria-label="Cargando" />
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 5_000 } },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <WalletProvider>
      <TooltipProvider>
        <Sonner richColors closeButton />
        <BrowserRouter>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/entrar" element={<SignIn />} />
              <Route path="/guia" element={<Guide />} />
              {/* Institutions and collection centers ask for their part here, without an account (docs/adr/0052). */}
              <Route path="/solicitud/institucion" element={<RequestForm kind="host" />} />
              <Route path="/solicitud/centro" element={<RequestForm kind="center" />} />
              <Route path="/sites" element={<Sites />} />
              <Route path="/console" element={<Console />} />
              <Route path="/center" element={<CenterPortal />} />
              <Route path="/multisig" element={<Multisig />} />
              {/* An address saved or shared before sites existed; the API's aliases are gone (docs/adr/0011). */}
              <Route path="/residence" element={<Navigate to="/sites" replace />} />
              <Route path="/recycling" element={<RecyclingPage />} />
              <Route path="/container/:containerId" element={<ContainerScreen />} />
              {/* The hackathon's "Próximamente" pages: collectors and merchants have had their screens in the
                  app since docs/adr/0012 and 0029; the guide says where (docs/adr/0051). */}
              <Route path="/collectors" element={<Navigate to={{ pathname: "/guia", hash: "#recolectores" }} replace />} />
              <Route path="/validator" element={<Navigate to="/console" replace />} />
              <Route path="/marketplace" element={<Navigate to={{ pathname: "/guia", hash: "#comercios" }} replace />} />
              <Route path="/certificates/:certificateId" element={<CertificatePage />} />
              <Route path="/privacidad" element={<Legal kind="privacy" />} />
              <Route path="/terminos" element={<Legal kind="terms" />} />
              {/* The hackathon's "Mis certificados": hosts' certificates are listed on their dashboard. */}
              <Route path="/my-certificates" element={<Navigate to="/sites" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </WalletProvider>
  </QueryClientProvider>
);

export default App;
