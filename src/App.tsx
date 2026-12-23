import { useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { TenantProvider, useTenant } from './context/TenantContext';
import { AdminStudioApp } from './pages/AdminStudioApp';
import { DemoCaixaPreview } from './pages/DemoCaixaPreview';
import { DemoPresentationApp } from './pages/DemoPresentationApp';
import { LandingPage } from './pages/LandingPage';
import { PublicStudioApp } from './pages/PublicStudioApp';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, search]);
  return null;
}

function TenantRouterView() {
  const { resolution } = useTenant();

  if (resolution.kind === 'landing') {
    return <LandingPage />;
  }

  if (resolution.kind === 'super_admin') {
    return <SuperAdminDashboard />;
  }

  if (resolution.kind === 'demo' && resolution.mode === 'present') {
    return <DemoPresentationApp />;
  }

  if (resolution.kind === 'demo' && resolution.mode === 'caixa') {
    return <DemoCaixaPreview />;
  }

  if (resolution.mode === 'admin') {
    return <AdminStudioApp />;
  }

  return <PublicStudioApp />;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <TenantProvider>
          <TenantRouterView />
        </TenantProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
