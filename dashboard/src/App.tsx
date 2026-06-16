import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { api } from './lib/api';
import { DotBackground } from './components/ui/DotBackground';
import type { AppConfig } from './types';

const Layout = lazy(() => import('./components/layout/Layout'));
const OnboardingWizard = lazy(() => import('./pages/onboarding/OnboardingWizard'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
export const DASHBOARD_HANDOFF_FLAG = 'consentry_dashboard_handoff';
export const DASHBOARD_HANDOFF_EVENT = 'consentry:dashboard-handoff';
export const DASHBOARD_HANDOFF_TAB_KEY = 'consentry_dashboard_handoff_tab';

function RouteFallback() {
  return (
    <DotBackground>
      <div className="min-h-screen" />
    </DotBackground>
  );
}

function hasDashboardHandoff() {
  return sessionStorage.getItem(DASHBOARD_HANDOFF_FLAG) === 'true';
}

// In dev mode, always treat the user as onboarded so both /onboarding and
// /dashboard are freely accessible without toggling any config file.
const DEV_MODE = import.meta.env.DEV;

function isOnboarded(config: AppConfig | null, dashboardHandoff: boolean) {
  if (DEV_MODE) return true;
  return dashboardHandoff || config?.onboarding?.completed === true;
}

function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [dashboardHandoff, setDashboardHandoff] = useState<boolean>(() => hasDashboardHandoff());

  useEffect(() => {
    let cancelled = false;

    async function loadConfig() {
      try {
        const serverConfig = await api.get<AppConfig>('/config');
        if (cancelled) return;
        if (serverConfig?.onboarding?.completed === true && hasDashboardHandoff()) {
          sessionStorage.removeItem(DASHBOARD_HANDOFF_FLAG);
          setDashboardHandoff(false);
        }
        setConfig(serverConfig);
      } catch {
        if (!cancelled) {
          setConfig(dashboardHandoff ? { onboarding: { completed: true } } : {});
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadConfig();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleDashboardHandoff = () => {
      const nextHandoff = hasDashboardHandoff();
      setDashboardHandoff(nextHandoff);
      if (nextHandoff) {
        setConfig((current) => ({
          ...(current ?? {}),
          onboarding: {
            completed: true,
            completedAt: current?.onboarding?.completedAt,
          },
        }));
      }
    };

    window.addEventListener(DASHBOARD_HANDOFF_EVENT, handleDashboardHandoff);
    return () => {
      window.removeEventListener(DASHBOARD_HANDOFF_EVENT, handleDashboardHandoff);
    };
  }, []);

  if (loading) {
    return <RouteFallback />;
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            path="/onboarding"
            element={!DEV_MODE && isOnboarded(config, dashboardHandoff) && !dashboardHandoff ? <Navigate to="/dashboard" replace /> : <OnboardingWizard />}
          />
          <Route
            path="/"
            element={isOnboarded(config, dashboardHandoff) ? <Navigate to="/dashboard" replace /> : <Navigate to="/onboarding" replace />}
          />
          <Route
            path="/dashboard"
            element={isOnboarded(config, dashboardHandoff) ? <Dashboard /> : <Navigate to="/onboarding" replace />}
          />
          <Route element={<Layout />}>

          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
