import { createContext, useContext, useState, type ReactNode } from 'react';

interface ReducedMotionContextValue {
  reduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
}

const ReducedMotionContext = createContext<ReducedMotionContextValue | null>(null);

const STORAGE_KEY = 'consentry_reduce_motion';

function applyReduceMotion(value: boolean) {
  if (value) {
    document.documentElement.dataset.reduceMotion = 'true';
  } else {
    delete document.documentElement.dataset.reduceMotion;
  }
}

function getStoredValue(): boolean {
  return localStorage.getItem(STORAGE_KEY) === 'true';
}

export function initializeReduceMotion() {
  applyReduceMotion(getStoredValue());
}

export function ReducedMotionProvider({ children }: { children: ReactNode }) {
  const [reduceMotion, setReduceMotionState] = useState<boolean>(() => getStoredValue());

  const setReduceMotion = (value: boolean) => {
    localStorage.setItem(STORAGE_KEY, String(value));
    setReduceMotionState(value);
    applyReduceMotion(value);
  };

  return (
    <ReducedMotionContext.Provider value={{ reduceMotion, setReduceMotion }}>
      {children}
    </ReducedMotionContext.Provider>
  );
}

export function useReducedMotion() {
  const ctx = useContext(ReducedMotionContext);
  if (!ctx) throw new Error('useReducedMotion must be used inside ReducedMotionProvider');
  return ctx;
}
