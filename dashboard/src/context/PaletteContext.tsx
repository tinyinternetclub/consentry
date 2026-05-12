import { createContext, useContext, useState, useEffect } from 'react';

export interface ColorTheme {
  id: string;
  label: string;
  swatches: string[];  // hex values shown in the picker
  accent: string;      // hex used for CSS variable --palette-accent
  available: boolean;
  risk: {
    low: string;
    medium: string;
    high: string;
    critical: string;
  };
  status: {
    allow: string;
    allowSession: string;
    deny: string;
    pending: string;
    completed: string;
    expired: string;
    limited: string;
  };
  neutral: string;
  dot: {
    allow: string;
    allowSession: string;
    deny: string;
    pending: string;
    completed: string;
    expired: string;
  };
  chart: {
    allowed: string;
    consented: string;
    blocked: string;
    expired: string;
  };
}

export const THEMES: ColorTheme[] = [
  {
    id: 'grove',
    label: 'Grove',
    swatches: ['#B8DCD3', '#5F9A8C', '#D8B8A8'],
    accent: '#5F9A8C',
    available: true,
    risk: {
      low:      'bg-neutral-100 text-neutral-500 ring-1 ring-inset ring-neutral-300/40 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      medium:   'bg-sage-100 text-sage-600 ring-1 ring-inset ring-sage-300/35 dark:bg-sage-950/55 dark:text-sage-100 dark:ring-sage-500/30',
      high:     'bg-clay-100 text-clay-500 ring-1 ring-inset ring-clay-300/35 dark:bg-clay-950/55 dark:text-clay-100 dark:ring-clay-500/30',
      critical: 'bg-clay-200 text-clay-600 ring-1 ring-inset ring-clay-400/35 dark:bg-clay-900/65 dark:text-clay-50 dark:ring-clay-500/35',
    },
    status: {
      allow:        'bg-[#E5F5F1] text-sage-700 ring-[#B8DCD3]/80 dark:bg-[#B8DCD3]/20 dark:text-[#B8DCD3] dark:ring-[#B8DCD3]/30',
      allowSession: 'bg-sage-100 text-sage-600 ring-sage-400/20 dark:bg-sage-900/60 dark:text-sage-100 dark:ring-sage-500/30',
      deny:         'bg-[#F5ECE4] text-[#8A6137] ring-[#E2C8AF]/70 dark:bg-[#F5ECE4]/12 dark:text-[#E2C8AF] dark:ring-[#E2C8AF]/30',
      pending:      'bg-[#D2E8FC] text-[#3273AD] ring-[#3273AD]/30 dark:bg-[#3273AD]/12 dark:text-[#3273AD] dark:ring-[#3273AD]/30',
      completed:    'bg-neutral-100 text-neutral-400 ring-neutral-300/20 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-neutral-600/30',
      expired:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      limited:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
    },
    neutral: 'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-sage-950/45 dark:text-sage-100 dark:ring-sage-500/25',
    dot: {
      allow:        'bg-sage-400',
      allowSession: 'bg-sage-500',
      deny:         'bg-clay-400',
      pending:      'bg-neutral-400',
      completed:    'bg-neutral-300',
      expired:      'bg-clay-300',
    },
    chart: {
      allowed:   '#96CBBE',
      consented: '#4093cc',
      blocked:   '#f88910',
      expired:   '#B8E1FF',
    },
  },
];

const STORAGE_KEY = 'consentry_palette';
const DEFAULT_ID = 'grove';

interface PaletteContextValue {
  theme: ColorTheme;
  setThemeId: (id: string) => void;
}

const PaletteContext = createContext<PaletteContextValue | null>(null);

export function PaletteProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY) ?? DEFAULT_ID;
  });

  const theme = THEMES.find((t) => t.id === themeId && t.available) ?? THEMES[0];

  const setThemeId = (id: string) => {
    setThemeIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-palette', theme.id);
    document.documentElement.style.setProperty('--palette-accent', theme.accent);
  }, [theme.id, theme.accent]);

  return (
    <PaletteContext.Provider value={{ theme, setThemeId }}>
      {children}
    </PaletteContext.Provider>
  );
}

export function usePalette() {
  const ctx = useContext(PaletteContext);
  if (!ctx) throw new Error('usePalette must be used within PaletteProvider');
  return ctx;
}
