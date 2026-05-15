import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { api } from './lib/api';
import type { AppConfig } from './types';

const Layout = lazy(() => import('./components/layout/Layout'));
const OnboardingWizard = lazy(() => import('./pages/onboarding/OnboardingWizard'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));

function RouteFallback() {
  return <div className="min-h-screen bg-white dark:bg-neutral-950" />;
}

const LEGACY_ONBOARDED_KEY = 'consentry_onboarded';

function isOnboarded(config: AppConfig | null) {
  return config?.onboarding?.completed === true;
}

function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const legacyOnboarded = localStorage.getItem(LEGACY_ONBOARDED_KEY) === 'true';

    async function loadConfig() {
      try {
        const serverConfig = await api.get<AppConfig>('/config');
        if (cancelled) return;

        if (!serverConfig.onboarding?.completed && legacyOnboarded) {
          const migrated = await api.put<AppConfig>('/config', {
            onboarding: {
              completed: true,
              completedAt: new Date().toISOString(),
            },
          });
          if (cancelled) return;
          setConfig(migrated);
        } else {
          setConfig(serverConfig);
        }
      } catch {
        if (!cancelled) {
          setConfig(legacyOnboarded ? { onboarding: { completed: true } } : {});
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

  if (loading) {
    return <RouteFallback />;
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            path="/onboarding"
            element={isOnboarded(config) ? <Navigate to="/dashboard" replace /> : <OnboardingWizard />}
          />
          <Route
            path="/"
            element={isOnboarded(config) ? <Navigate to="/dashboard" replace /> : <Navigate to="/onboarding" replace />}
          />
          <Route
            path="/dashboard"
            element={isOnboarded(config) ? <Dashboard /> : <Navigate to="/onboarding" replace />}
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
