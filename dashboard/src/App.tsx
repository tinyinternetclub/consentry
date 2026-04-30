import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/layout/Layout';
import OnboardingWizard from './pages/onboarding/OnboardingWizard';
import Dashboard from './pages/dashboard/Dashboard';


function App() {
  const isOnboarded = localStorage.getItem('consentry_onboarded') === 'true';

  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}

export default App;
