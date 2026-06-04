interface ToggleProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export default function Toggle({
  enabled,
  onChange,
  label,
  description,
  disabled = false,
}: ToggleProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      {(label || description) && (
        <div className="flex-1 min-w-0">
          {label && (
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              {label}
            </p>
          )}
          {description && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {description}
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        disabled={disabled}
        onClick={() => onChange(!enabled)}
        className={`relative inline-flex h-[20.5px] w-9 flex-shrink-0 cursor-pointer rounded-[4px] border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-offset-2 ${
          disabled ? "opacity-50 cursor-not-allowed" : ""
        } ${enabled ? "bg-[var(--palette-accent)]" : "bg-neutral-200 dark:bg-neutral-700"}`}
        style={
          enabled
            ? ({
                focusRingColor: "var(--palette-accent)",
              } as React.CSSProperties)
            : undefined
        }
      >
        <span
          className={`pointer-events-none inline-block mt-[1px] h-[14.5px] w-[14.5px] transform rounded-[4px] bg-white ring-0 transition duration-200 ease-in-out ${
            enabled ? "translate-x-[16px]" : "translate-x-[2px]"
          }`}
        />
      </button>
    </div>
  );
}
