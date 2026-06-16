import { createContext, useContext, useState } from 'react';

const STORAGE_KEY = 'consentry_time_24h';

interface TimeFormatContextValue {
  use24Hour: boolean;
  setUse24Hour: (v: boolean) => void;
  formatTime: (date: Date) => string;
}

const TimeFormatContext = createContext<TimeFormatContextValue | null>(null);

export function TimeFormatProvider({ children }: { children: React.ReactNode }) {
  const [use24Hour, setUse24HourState] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  });

  const setUse24Hour = (v: boolean) => {
    setUse24HourState(v);
    localStorage.setItem(STORAGE_KEY, String(v));
  };

  const formatTime = (date: Date): string =>
    date.toLocaleTimeString(use24Hour ? 'en-GB' : 'en-US', {
      hour: use24Hour ? '2-digit' : 'numeric',
      minute: '2-digit',
      hour12: !use24Hour,
    });

  return (
    <TimeFormatContext.Provider value={{ use24Hour, setUse24Hour, formatTime }}>
      {children}
    </TimeFormatContext.Provider>
  );
}

export function useTimeFormat() {
  const ctx = useContext(TimeFormatContext);
  if (!ctx) throw new Error('useTimeFormat must be used within TimeFormatProvider');
  return ctx;
}
