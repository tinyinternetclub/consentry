import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

const Layout = lazy(() => import('./components/layout/Layout'));
const OnboardingWizard = lazy(() => import('./pages/onboarding/OnboardingWizard'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));

function RouteFallback() {
  return <div className="min-h-screen bg-white dark:bg-neutral-950" />;
}


function App() {
  const isOnboarded = localStorage.getItem('consentry_onboarded') === 'true';

  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/onboarding" element={<OnboardingWizard />} />
          <Route
            path="/"
            element={isOnboarded ? <Navigate to="/dashboard" replace /> : <Navigate to="/onboarding" replace />}
          />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route element={<Layout />}>

          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
