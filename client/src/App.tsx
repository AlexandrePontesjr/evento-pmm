import type { ComponentType } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { Loader2 } from "lucide-react";
import { APP_BASE_PATH } from "@/lib/basePath";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import NotFound from "@/pages/not-found";
import CampaignHub from "@/pages/CampaignHub";
import LoginPage from "@/pages/LoginPage";
import AuditPage from "@/pages/AuditPage";
import PreRegistrationPage from "@/pages/PreRegistrationPage";
import PreRegistrationQrPage from "@/pages/PreRegistrationQrPage";
import ReportsPage from "@/pages/ReportsPage";
import AvatarsPage from "@/pages/AvatarsPage";
import SettingsPage from "@/pages/SettingsPage";
import Home from "@/pages/home";
import ThemeStudio from "@/pages/ThemeStudio";
import OperatorConsole from "@/pages/OperatorConsole";
import CheckinPage from "@/pages/CheckinPage";
import CheckinQrPrintPage from "@/pages/CheckinQrPrintPage";
import ParticipantsControlPage from "@/pages/ParticipantsControlPage";
import EventPanelPage from "@/pages/EventPanelPage";
import ParticipantPortalPage from "@/pages/ParticipantPortalPage";
import BuffetScannerPage from "@/pages/BuffetScannerPage";
import CertificateValidatePage from "@/pages/CertificateValidatePage";

function RequireAuth({ component: Component }: { component: ComponentType }) {
  const { loading, authenticated } = useAuth();
  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-slate-50 via-white to-slate-100 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-slate-500" />
      </div>
    );
  }
  if (!authenticated) {
    return <LoginPage />;
  }
  return <Component />;
}

function Router() {
  return (
    <WouterRouter base={APP_BASE_PATH || undefined}>
      <Switch>
        <Route path="/login" component={LoginPage} />
        <Route path="/">{() => <RequireAuth component={CampaignHub} />}</Route>
        <Route path="/auditoria">{() => <RequireAuth component={AuditPage} />}</Route>
        <Route path="/avatares">{() => <RequireAuth component={AvatarsPage} />}</Route>
        <Route path="/configuracoes">{() => <RequireAuth component={SettingsPage} />}</Route>
        <Route path="/evento/:slug" component={Home} />
        <Route path="/evento/:slug/estudio">{() => <RequireAuth component={ThemeStudio} />}</Route>
        <Route path="/evento/:slug/controle">{() => <RequireAuth component={OperatorConsole} />}</Route>
        <Route path="/evento/:slug/inscricao" component={PreRegistrationPage} />
        <Route path="/evento/:slug/inscricao-qr" component={PreRegistrationQrPage} />
        <Route path="/evento/:slug/relatorios">{() => <RequireAuth component={ReportsPage} />}</Route>
        <Route path="/evento/:slug/checkin" component={CheckinPage} />
        <Route path="/evento/:slug/participantes">{() => <RequireAuth component={ParticipantsControlPage} />}</Route>
        <Route path="/evento/:slug/checkin-qr" component={CheckinQrPrintPage} />
        <Route path="/evento/:slug/painel">{() => <RequireAuth component={EventPanelPage} />}</Route>
        <Route path="/evento/:slug/painel/:tab">{() => <RequireAuth component={EventPanelPage} />}</Route>
        <Route path="/evento/:slug/portal" component={ParticipantPortalPage} />
        <Route path="/evento/:slug/credencial" component={ParticipantPortalPage} />
        <Route path="/evento/:slug/credencial/:numero" component={ParticipantPortalPage} />
        <Route path="/evento/:slug/buffet-scanner">{() => <RequireAuth component={BuffetScannerPage} />}</Route>
        <Route path="/certificado/validar" component={CertificateValidatePage} />
        <Route path="/certificado/validar/:code" component={CertificateValidatePage} />
        <Route component={NotFound} />
      </Switch>
    </WouterRouter>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <Toaster />
          <Router />
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
