import { useEffect, useRef, useState } from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme, type ThemeMode } from '../../context/ThemeContext';

const options: { mode: ThemeMode; icon: typeof Sun; label: string }[] = [
  { mode: 'light', icon: Sun, label: 'Light' },
  { mode: 'dark', icon: Moon, label: 'Dark' },
  { mode: 'system', icon: Monitor, label: 'System' },
];

interface Props {
  /** Visual style: 'onboarding' uses neutral tones, 'sidebar' uses slate tones */
  variant?: 'onboarding' | 'sidebar';
}

export default function ThemeToggle({ variant = 'onboarding' }: Props) {
  const { mode, setMode, resolvedTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const ActiveIcon = resolvedTheme === 'dark' ? Moon : Sun;

  const triggerClass =
    variant === 'sidebar'
      ? 'w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors'
      : 'w-8 h-8 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors';

  const menuClass =
    variant === 'sidebar'
      ? 'absolute bottom-full left-0 mb-2 w-36 rounded-lg border border-slate-700 bg-slate-800 shadow-xl overflow-hidden'
      : 'absolute top-full right-0 mt-2 w-36 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden';

  const itemBase =
    variant === 'sidebar'
      ? 'w-full flex items-center gap-2.5 px-3 py-2 text-[13px] transition-colors'
      : 'w-full flex items-center gap-2.5 px-3 py-2 text-[13px] transition-colors';

  const itemActive =
    variant === 'sidebar'
      ? 'bg-slate-700 text-white'
      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white';

  const itemInactive =
    variant === 'sidebar'
      ? 'text-slate-300 hover:bg-slate-700/60 hover:text-white'
      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 hover:text-neutral-900 dark:hover:text-white';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={triggerClass}
        aria-label="Toggle theme"
      >
        <ActiveIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />
      </button>

      {open && (
        <div className={menuClass} role="menu">
          {options.map(({ mode: m, icon: Icon, label }) => (
            <button
              key={m}
              onClick={() => { setMode(m); setOpen(false); }}
              className={`${itemBase} ${mode === m ? itemActive : itemInactive}`}
              role="menuitem"
            >
              <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
              <span style={{ fontFamily: "'Chivo Mono', monospace" }}>{label}</span>
              {mode === m && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-current opacity-70" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
