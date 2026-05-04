import { Settings, X } from 'lucide-react';
import ThemeToggle from '../ui/ThemeToggle';

interface AppHeaderProps {
  mode: 'dashboard' | 'settings';
  onSettingsOpen: () => void;
  onSettingsClose: () => void;
}

export default function AppHeader({ mode, onSettingsOpen, onSettingsClose }: AppHeaderProps) {
  return (
    <header className="h-14 flex items-center flex-shrink-0 fixed top-0 left-0 right-0 z-[60] backdrop-blur-lg bg-white/40 dark:bg-neutral-950/40">
      <div className="w-full px-6 flex items-center justify-between">
        <span className="font-medium text-[18px] text-neutral-900 dark:text-neutral-100 tracking-tight">
          Consentry
        </span>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          {mode === 'dashboard' ? (
            <button
              onClick={onSettingsOpen}
              className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Open settings"
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
          ) : (
            <button
              onClick={onSettingsClose}
              className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Close settings"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
