import { Sun, Moon, Monitor } from "lucide-react";
import { useTheme, type ThemeMode } from "../../context/ThemeContext";
import DropdownMenu from "./DropdownMenu";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export default function ThemeToggle() {
  const { mode, setMode, resolvedTheme } = useTheme();
  const ActiveIcon = resolvedTheme === "dark" ? Moon : Sun;

  return (
    <DropdownMenu
      value={mode}
      options={OPTIONS}
      onChange={(v) => setMode(v as ThemeMode)}
      triggerVariant="unstyled"
      contentClassName="z-[120]"
      showSelectedDot
      triggerClassName="w-8 h-8 flex items-center justify-center rounded-md text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
      triggerContent={
        <ActiveIcon
          className="w-[18px] h-[18px]"
          strokeWidth={1}
          aria-hidden="true"
        />
      }
    />
  );
}
