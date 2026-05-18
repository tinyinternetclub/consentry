import { cn } from "../../lib/utils";

interface SelectableCardProps {
  type: "checkbox" | "radio";
  selected: boolean;
  onToggle: () => void;
  icon: React.ElementType;
  iconStrokeWidth?: number;
  title: string;
  description?: React.ReactNode;
  badge?: string;
  detail?: string;
  children?: React.ReactNode;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
}

export default function SelectableCard({
  type,
  selected,
  onToggle,
  icon: Icon,
  iconStrokeWidth = 1.5,
  title,
  description,
  badge,
  detail,
  children,
  disabled,
  readOnly,
  className,
}: SelectableCardProps) {
  const borderClass = selected
    ? "border-sage-300 bg-sage-50 dark:border-sage-600 dark:bg-sage-900/40"
    : "border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-neutral-300 dark:hover:border-neutral-600";

  const iconBgClass = selected
    ? "bg-sage-200 text-sage-700 dark:bg-sage-700 dark:text-sage-100"
    : "bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400";

  const handleContainerClick = (e: React.MouseEvent) => {
    if (disabled || readOnly) return;
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("code") ||
      target.closest("input")
    ) {
      return;
    }
    onToggle();
  };

  return (
    <div
      className={cn(
        "w-full rounded-[4px] border transition-all duration-200",
        !disabled && !readOnly && "cursor-pointer",
        readOnly && "cursor-default",
        borderClass,
        disabled && "opacity-50 cursor-not-allowed",
        className,
      )}
      onClick={handleContainerClick}
    >
      <input
        type={type}
        id=""
        checked={selected}
        onChange={disabled || readOnly ? undefined : onToggle}
        disabled={disabled || readOnly}
        className="sr-only"
      />
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-4">
          <div
            className={cn(
              "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0",
              iconBgClass,
            )}
          >
            <Icon className="w-5 h-5" strokeWidth={iconStrokeWidth} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 ">
                {title}
              </h3>
              {badge && (
                <span className="text-[10px] font-semibold uppercase tracking-wider text-sage-600 dark:text-sage-400 bg-sage-100 dark:bg-sage-950/50 px-1.5 py-0.5 rounded">
                  {badge}
                </span>
              )}
            </div>
            {description && (
              <div className="text-xs text-neutral-500 dark:text-neutral-400 font-normal mt-1 leading-relaxed ">
                {description}
              </div>
            )}
            {detail && (
              <p className="text-xs text-neutral-500 dark:text-neutral-500 mt-3 leading-relaxed ">
                {detail}
              </p>
            )}
          </div>
        </div>
        {type === "checkbox" && selected && children}
      </div>
    </div>
  );
}
