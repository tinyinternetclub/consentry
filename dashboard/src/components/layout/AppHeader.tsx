import { Settings, X, Server } from "lucide-react";
import ThemeToggle from "../ui/ThemeToggle";
import InfoTooltip from "../ui/InfoTooltip";
import { useApiHealth } from "../../hooks/useApiHealth";

interface AppHeaderProps {
  mode: "dashboard" | "settings" | "onboarding";
  onSettingsOpen: () => void;
  onSettingsClose: () => void;
}

export default function AppHeader({
  mode,
  onSettingsOpen,
  onSettingsClose,
}: AppHeaderProps) {
  const apiHealth = useApiHealth(true);

  return (
    <header className={`fixed top-0 left-0 right-0 ${mode === "settings" ? "z-[110]" : "z-[100]"} h-20 flex-shrink-0 pointer-events-none`}>
      {/* solid readable top area */}
      <div className="absolute inset-x-0 top-0 h-14 bg-white dark:bg-neutral-950" />

      {/* feathered blur fade */}
      <div
        className="
      absolute inset-x-0 top-0 h-32
      bg-white/70 dark:bg-neutral-950/70
      backdrop-blur-[14px]
      [mask-image:linear-gradient(to_bottom,black_0%,black_45%,transparent_100%)]
      [-webkit-mask-image:linear-gradient(to_bottom,black_0%,black_45%,transparent_100%)]
    "
      />

      {/* actual header content */}
      <div className="relative z-10 h-20 pb-7 w-full px-6 flex items-center justify-between pointer-events-auto">
        <span className="font-medium text-[18px] text-neutral-900 dark:text-neutral-100 tracking-tight">
          Consentry
        </span>

        <div className="flex items-center gap-1">
          {/* API Status Indicator - Server icon with status dot */}
          {apiHealth !== 'online' && (
            <div className="flex items-center gap-1.5 py-1 rounded-md mr-1">
              <InfoTooltip
                text={apiHealth === 'checking' ? 'Checking API status...' : 'API offline. Go to Settings → Auto-start to enable auto-start and fix this permanently.'}
                preferredPosition="bottom"
              >
                <div className="relative cursor-help">
                  <Server className="w-[16px] h-[16px] text-neutral-400" strokeWidth={1.5} />
                  {/* Status dot positioned on top-right of server icon */}
                  <span
                    className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-neutral-950 ${
                      apiHealth === 'checking'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-red-500 animate-pulse'
                    }`}
                  />
                </div>
              </InfoTooltip>
              <span
                className={`text-[12px] font-medium ${
                  apiHealth === 'checking'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {/* {apiHealth === 'checking' ? 'Checking…' : 'Offline'} */}
              </span>
            </div>
          )}
          <ThemeToggle />

          {mode === "dashboard" ? (
            <button
              onClick={onSettingsOpen}
              className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Open settings"
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
          ) : mode !== "onboarding" ? (
            <button
              onClick={onSettingsClose}
              className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Close settings"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
          ) : (
            <div />
          )}
        </div>
      </div>
    </header>
  );
}
