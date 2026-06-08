import { Settings, X } from "lucide-react";
import ThemeToggle from "../ui/ThemeToggle";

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
  return (
    <header className="fixed top-0 left-0 right-0 z-[90] h-20 flex-shrink-0 pointer-events-none">
      {/* solid readable top area — matches the page background (neutral-50) */}
      <div className="absolute inset-x-0 top-0 h-14 bg-neutral-50 dark:bg-neutral-950" />

      {/* feathered blur fade */}
      <div
        className="
      absolute inset-x-0 top-0 h-32
      bg-neutral-50/70 dark:bg-neutral-950/70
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
          <ThemeToggle />

          {mode === "dashboard" ? (
            <button
              onClick={onSettingsOpen}
              className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Open settings"
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={1} />
            </button>
          ) : mode !== "onboarding" ? (
            <button
              onClick={onSettingsClose}
              className="w-8 h-8 flex items-center justify-center rounded-md text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Close settings"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1} />
            </button>
          ) : (
            <div />
          )}
        </div>
      </div>
    </header>
  );
}
