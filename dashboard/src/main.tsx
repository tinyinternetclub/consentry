import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { initializeTheme, ThemeProvider } from './context/ThemeContext.tsx';
import { PaletteProvider } from './context/PaletteContext.tsx';
import { TimeFormatProvider } from './context/TimeFormatContext.tsx';
import { AgentsProvider } from './context/AgentsContext.tsx';
import { initializeReduceMotion, ReducedMotionProvider } from './context/ReducedMotionContext.tsx';
import './index.css';

initializeTheme();
initializeReduceMotion();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ReducedMotionProvider>
        <PaletteProvider>
          <TimeFormatProvider>
            <AgentsProvider>
              <App />
            </AgentsProvider>
          </TimeFormatProvider>
        </PaletteProvider>
      </ReducedMotionProvider>
    </ThemeProvider>
  </StrictMode>
);
