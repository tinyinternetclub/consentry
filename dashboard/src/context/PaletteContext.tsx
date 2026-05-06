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
    limited: string;
  };
  neutral: string;
  dot: {
    allow: string;
    allowSession: string;
    deny: string;
    pending: string;
    completed: string;
  };
  chart: {
    allowed: string;
    consented: string;
    blocked: string;
  };
}

export const THEMES: ColorTheme[] = [
  {
    id: 'grove',
    label: 'Grove',
    swatches: ['#B8CEB4', '#728C6E', '#D8B8A8'],
    accent: '#728C6E',
    available: true,
    risk: {
      low:      'bg-neutral-100 text-neutral-500 ring-1 ring-inset ring-neutral-300/40 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      medium:   'bg-sage-100 text-sage-600 ring-1 ring-inset ring-sage-300/35 dark:bg-sage-950/55 dark:text-sage-100 dark:ring-sage-500/30',
      high:     'bg-clay-100 text-clay-500 ring-1 ring-inset ring-clay-300/35 dark:bg-clay-950/55 dark:text-clay-100 dark:ring-clay-500/30',
      critical: 'bg-clay-200 text-clay-600 ring-1 ring-inset ring-clay-400/35 dark:bg-clay-900/65 dark:text-clay-50 dark:ring-clay-500/35',
    },
    status: {
      allow:        'bg-sage-50 text-sage-600 ring-sage-400/20 dark:bg-sage-950/55 dark:text-sage-200 dark:ring-sage-500/30',
      allowSession: 'bg-sage-100 text-sage-600 ring-sage-400/20 dark:bg-sage-900/60 dark:text-sage-100 dark:ring-sage-500/30',
      deny:         'bg-clay-100 text-clay-500 ring-clay-400/20 dark:bg-clay-950/55 dark:text-clay-200 dark:ring-clay-500/30',
      pending:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      completed:    'bg-neutral-100 text-neutral-400 ring-neutral-300/20 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-neutral-600/30',
      limited:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
    },
    neutral: 'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-sage-950/45 dark:text-sage-100 dark:ring-sage-500/25',
    dot: {
      allow:        'bg-sage-400',
      allowSession: 'bg-sage-500',
      deny:         'bg-clay-400',
      pending:      'bg-neutral-400',
      completed:    'bg-neutral-300',
    },
    chart: {
      allowed:   'hsl(120 20% 58%)',
      consented: 'hsl(128 15% 48%)',
      blocked:   'hsl(20 30% 58%)',
    },
  },
  {
    id: 'tidal',
    label: 'Tidal',
    swatches: ['#BACDE5', '#6A92C0', '#D8C0C8'],
    accent: '#6A92C0',
    available: true,
    risk: {
      low:      'bg-neutral-100 text-neutral-500 ring-1 ring-inset ring-neutral-300/40 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      medium:   'bg-mist-100 text-mist-600 ring-1 ring-inset ring-mist-300/35 dark:bg-mist-950/55 dark:text-mist-100 dark:ring-mist-500/30',
      high:     'bg-blush-100 text-blush-500 ring-1 ring-inset ring-blush-300/35 dark:bg-blush-950/55 dark:text-blush-100 dark:ring-blush-500/30',
      critical: 'bg-blush-200 text-blush-600 ring-1 ring-inset ring-blush-400/35 dark:bg-blush-900/65 dark:text-blush-50 dark:ring-blush-500/35',
    },
    status: {
      allow:        'bg-mist-50 text-mist-600 ring-mist-400/20 dark:bg-mist-950/55 dark:text-mist-200 dark:ring-mist-500/30',
      allowSession: 'bg-mist-100 text-mist-600 ring-mist-400/20 dark:bg-mist-900/60 dark:text-mist-100 dark:ring-mist-500/30',
      deny:         'bg-blush-100 text-blush-500 ring-blush-400/20 dark:bg-blush-950/55 dark:text-blush-200 dark:ring-blush-500/30',
      pending:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      completed:    'bg-neutral-100 text-neutral-400 ring-neutral-300/20 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-neutral-600/30',
      limited:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
    },
    neutral: 'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-mist-950/45 dark:text-mist-100 dark:ring-mist-500/25',
    dot: {
      allow:        'bg-mist-400',
      allowSession: 'bg-mist-500',
      deny:         'bg-blush-400',
      pending:      'bg-neutral-400',
      completed:    'bg-neutral-300',
    },
    chart: {
      allowed:   'hsl(215 35% 62%)',
      consented: 'hsl(225 28% 68%)',
      blocked:   'hsl(345 28% 62%)',
    },
  },
  {
    id: 'dune',
    label: 'Dune',
    swatches: ['#BAD5F0', '#5A9ED4', '#C4A098'],
    accent: '#0EA5E9',
    available: true,
    risk: {
      low:      'bg-neutral-100 text-neutral-500 ring-1 ring-inset ring-neutral-300/40 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      medium:   'bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-300/35 dark:bg-sky-950/55 dark:text-sky-100 dark:ring-sky-500/30',
      high:     'bg-clay-50 text-clay-500 ring-1 ring-inset ring-clay-300/35 dark:bg-clay-950/55 dark:text-clay-100 dark:ring-clay-500/30',
      critical: 'bg-clay-100 text-clay-600 ring-1 ring-inset ring-clay-400/35 dark:bg-clay-900/65 dark:text-clay-50 dark:ring-clay-500/35',
    },
    status: {
      allow:        'bg-sky-50 text-sky-600 ring-sky-300/30 dark:bg-sky-950/55 dark:text-sky-200 dark:ring-sky-500/35',
      allowSession: 'bg-sky-100 text-sky-600 ring-sky-300/30 dark:bg-sky-900/60 dark:text-sky-100 dark:ring-sky-500/35',
      deny:         'bg-clay-50 text-clay-500 ring-clay-400/20 dark:bg-clay-950/55 dark:text-clay-200 dark:ring-clay-500/30',
      pending:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      completed:    'bg-neutral-100 text-neutral-400 ring-neutral-300/20 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-neutral-600/30',
      limited:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
    },
    neutral: 'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-sky-950/45 dark:text-sky-100 dark:ring-sky-500/25',
    dot: {
      allow:        'bg-sky-400',
      allowSession: 'bg-sky-500',
      deny:         'bg-clay-400',
      pending:      'bg-neutral-400',
      completed:    'bg-neutral-300',
    },
    chart: {
      allowed:   'hsl(205 55% 62%)',
      consented: 'hsl(212 42% 55%)',
      blocked:   'hsl(18 35% 52%)',
    },
  },
  {
    id: 'slate',
    label: 'Slate',
    swatches: ['#DBEAFE', '#93C5FD', '#CBD5E1'],
    accent: '#60A5FA',
    available: true,
    risk: {
      low:      'bg-neutral-100 text-neutral-500 ring-1 ring-inset ring-neutral-300/40 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      medium:   'bg-blue-50 text-blue-500 ring-1 ring-inset ring-blue-300/35 dark:bg-blue-950/55 dark:text-blue-100 dark:ring-blue-500/30',
      high:     'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-300/35 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-500/30',
      critical: 'bg-slate-200 text-slate-600 ring-1 ring-inset ring-slate-400/35 dark:bg-slate-700/80 dark:text-slate-50 dark:ring-slate-500/35',
    },
    status: {
      allow:        'bg-blue-50 text-blue-500 ring-blue-300/30 dark:bg-blue-950/55 dark:text-blue-200 dark:ring-blue-500/35',
      allowSession: 'bg-blue-50 text-blue-600 ring-blue-300/30 dark:bg-blue-900/60 dark:text-blue-100 dark:ring-blue-500/35',
      deny:         'bg-slate-100 text-slate-500 ring-slate-400/20 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-500/30',
      pending:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      completed:    'bg-neutral-100 text-neutral-400 ring-neutral-300/20 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-neutral-600/30',
      limited:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
    },
    neutral: 'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-blue-950/45 dark:text-blue-100 dark:ring-blue-500/25',
    dot: {
      allow:        'bg-blue-300',
      allowSession: 'bg-blue-400',
      deny:         'bg-slate-400',
      pending:      'bg-neutral-400',
      completed:    'bg-neutral-300',
    },
    chart: {
      allowed:   'hsl(210 55% 72%)',
      consented: 'hsl(215 38% 62%)',
      blocked:   'hsl(220 18% 54%)',
    },
  },
  {
    id: 'terra',
    label: 'Terra',
    swatches: ['#A8D4CC', '#5A8878', '#E09070'],
    accent: '#14B8A6',
    available: true,
    risk: {
      low:      'bg-neutral-100 text-neutral-500 ring-1 ring-inset ring-neutral-300/40 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      medium:   'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-300/35 dark:bg-teal-950/55 dark:text-teal-100 dark:ring-teal-500/30',
      high:     'bg-orange-100 text-orange-600 ring-1 ring-inset ring-orange-300/35 dark:bg-orange-950/55 dark:text-orange-100 dark:ring-orange-500/30',
      critical: 'bg-orange-200 text-orange-700 ring-1 ring-inset ring-orange-400/35 dark:bg-orange-900/65 dark:text-orange-50 dark:ring-orange-500/35',
    },
    status: {
      allow:        'bg-teal-50 text-teal-700 ring-teal-400/20 dark:bg-teal-950/55 dark:text-teal-200 dark:ring-teal-500/30',
      allowSession: 'bg-teal-100 text-teal-700 ring-teal-400/20 dark:bg-teal-900/60 dark:text-teal-100 dark:ring-teal-500/30',
      deny:         'bg-orange-100 text-orange-600 ring-orange-400/20 dark:bg-orange-950/55 dark:text-orange-200 dark:ring-orange-500/30',
      pending:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
      completed:    'bg-neutral-100 text-neutral-400 ring-neutral-300/20 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-neutral-600/30',
      limited:      'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-neutral-700/80 dark:text-neutral-100 dark:ring-neutral-500/35',
    },
    neutral: 'bg-neutral-100 text-neutral-500 ring-neutral-400/20 dark:bg-teal-950/45 dark:text-teal-100 dark:ring-teal-500/25',
    dot: {
      allow:        'bg-teal-400',
      allowSession: 'bg-teal-500',
      deny:         'bg-orange-400',
      pending:      'bg-neutral-400',
      completed:    'bg-neutral-300',
    },
    chart: {
      allowed:   'hsl(170 38% 55%)',
      consented: 'hsl(160 30% 48%)',
      blocked:   'hsl(20 55% 60%)',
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
