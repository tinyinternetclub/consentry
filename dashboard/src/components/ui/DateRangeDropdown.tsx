import { useEffect, useRef, useState } from "react";
import { CalendarRange } from "lucide-react";
import { cn } from "../../lib/utils";

interface DateRangeDropdownProps {
  dateFrom: string;
  dateTo: string;
  onChange: (patch: { dateFrom: string; dateTo: string }) => void;
  className?: string;
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatDateRangeLabel(dateFrom: string, dateTo: string) {
  if (!dateFrom && !dateTo) return "All time";
  if (dateFrom && dateTo)
    return `${formatDate(dateFrom)} - ${formatDate(dateTo)}`;
  if (dateFrom) return `From ${formatDate(dateFrom)}`;
  return `Until ${formatDate(dateTo)}`;
}

function formatPresetDateRange(days: number) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  return {
    dateFrom: start.toISOString().slice(0, 10),
    dateTo: end.toISOString().slice(0, 10),
  };
}

function isMatchingRange(
  currentFrom: string,
  currentTo: string,
  preset: { dateFrom: string; dateTo: string },
) {
  return currentFrom === preset.dateFrom && currentTo === preset.dateTo;
}

export default function DateRangeDropdown({
  dateFrom,
  dateTo,
  onChange,
  className,
}: DateRangeDropdownProps) {
  const exitDurationMs = 180;
  const [open, setOpen] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isActive = open || Boolean(dateFrom || dateTo);

  useEffect(() => {
    if (!open) return;

    const onMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setIsRendered(true);
      return;
    }

    const timeout = window.setTimeout(
      () => setIsRendered(false),
      exitDurationMs,
    );
    return () => window.clearTimeout(timeout);
  }, [open]);

  return (
    <div className={cn("relative", className)} ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-3 border-0 border-b bg-transparent pl-1 pr-0 py-2 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-0",
          isActive
            ? "border-neutral-400 text-neutral-700 hover:border-neutral-400 dark:border-neutral-600 dark:text-neutral-200 dark:hover:border-neutral-500"
            : "border-neutral-200 text-neutral-500 hover:border-neutral-300 hover:text-neutral-700 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:text-neutral-300",
        )}
      >
        <span
          className={`min-w-0 truncate ${
            isActive
              ? "text-neutral-700 dark:text-neutral-200"
              : "text-neutral-400 dark:text-neutral-500"
          }`}
        >
          {formatDateRangeLabel(dateFrom, dateTo)}
        </span>
        <CalendarRange
          className={cn(
            "mr-[3px] h-4 w-4 flex-shrink-0",
            isActive
              ? "text-neutral-500 dark:text-neutral-300"
              : "text-neutral-400",
          )}
          strokeWidth={1.6}
        />
      </button>

      {isRendered ? (
        <div
          className="absolute right-0 top-full z-20 mt-2 w-[240px] max-w-full rounded-[4px] border border-neutral-200 bg-white p-3 will-change-transform dark:border-neutral-800 dark:bg-neutral-950"
          style={{
            animation: open
              ? "dropdown-enter 240ms cubic-bezier(0.16, 1, 0.3, 1) both"
              : "dropdown-exit 180ms cubic-bezier(0.55, 0.02, 0.78, 0.2) both",
            transformOrigin: "top right",
          }}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Today", range: formatPresetDateRange(1) },
                { label: "Last 7d", range: formatPresetDateRange(7) },
                { label: "Last 30d", range: formatPresetDateRange(30) },
              ].map((preset) => {
                const active = isMatchingRange(dateFrom, dateTo, preset.range);

                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onChange(preset.range);
                      setOpen(false);
                    }}
                    className={cn(
                      "rounded-[4px] border px-2.5 py-1 text-[11px] transition-colors",
                      active
                        ? "border-neutral-300 bg-neutral-100 text-neutral-800 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
                        : "border-neutral-200 text-neutral-500 hover:border-neutral-300 hover:text-neutral-800 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-100",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => onChange({ dateFrom: e.target.value, dateTo })}
                className="w-full rounded-[4px] border border-neutral-200 bg-white px-3 py-2 text-[14px] text-neutral-700 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => onChange({ dateFrom, dateTo: e.target.value })}
                className="w-full rounded-[4px] border border-neutral-200 bg-white px-3 py-2 text-[14px] text-neutral-700 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
              />
            </div>
            {dateFrom || dateTo ? (
              <button
                type="button"
                onClick={() => {
                  onChange({ dateFrom: "", dateTo: "" });
                  setOpen(false);
                }}
                className="text-xs text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
              >
                Clear dates
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
