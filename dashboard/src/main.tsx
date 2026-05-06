import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { PaletteProvider } from './context/PaletteContext.tsx';
import { TimeFormatProvider } from './context/TimeFormatContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <PaletteProvider>
        <TimeFormatProvider>
          <App />
        </TimeFormatProvider>
      </PaletteProvider>
    </ThemeProvider>
  </StrictMode>
);
