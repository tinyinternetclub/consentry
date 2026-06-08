import { useMemo, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "../../lib/utils";

interface ActivityFilterOption {
  label: string;
  value: string;
  icon?: React.ReactNode;
}

interface ActivityFilterGroup {
  label?: string;
  options: ActivityFilterOption[];
}

interface ActivityFilterDropdownProps {
  value: string | string[] | null;
  options: ActivityFilterOption[];
  groups?: ActivityFilterGroup[];
  onChange: (value: string | string[] | null) => void;
  placeholder?: string;
  nullable?: boolean;
  anyLabel?: string;
  searchable?: boolean;
  multiSelect?: boolean;
  className?: string;
  triggerClassName?: string;
}

const triggerBaseClassName =
  "inline-flex min-w-[110px] items-center justify-between gap-2 rounded-[4px] border px-3 py-2 text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950";

const triggerInactiveClassName =
  "border-neutral-200 bg-transparent text-neutral-500 hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-700 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:bg-neutral-900/70 dark:hover:text-neutral-300";

const triggerActiveClassName =
  "border-neutral-400 bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-900 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-neutral-500 dark:hover:text-white";

const itemClassName =
  "relative flex cursor-default select-none items-center rounded-lg py-2.5 pl-3 pr-9 text-[13px] text-neutral-600 outline-none transition-colors data-[highlighted]:bg-neutral-100 data-[highlighted]:text-neutral-900 dark:text-neutral-400 dark:data-[highlighted]:bg-neutral-800/80 dark:data-[highlighted]:text-white";

export default function ActivityFilterDropdown({
  value,
  options,
  groups,
  onChange,
  placeholder = "Select",
  nullable = false,
  anyLabel,
  searchable = false,
  multiSelect = false,
  className,
  triggerClassName,
}: ActivityFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const groupedOptions = groups?.flatMap((group) => group.options) ?? options;
  const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
  const selectedOption = !multiSelect
    ? groupedOptions.find((option) => option.value === value)
    : null;
  const selectedLabels = groupedOptions
    .filter((option) => selectedValues.includes(option.value))
    .map((option) => option.label);
  const resolvedAnyLabel = anyLabel ?? `Any ${placeholder.toLowerCase()}`;
  const showSearch = searchable || groupedOptions.length > 8;
  const normalizedQuery = query.trim().toLowerCase();
  const menuGroups = useMemo(() => {
    const sourceGroups = groups ?? [{ options }];
    if (!normalizedQuery) return sourceGroups;

    return sourceGroups
      .map((group) => ({
        ...group,
        options: group.options.filter((option) =>
          option.label.toLowerCase().includes(normalizedQuery),
        ),
      }))
      .filter((group) => group.options.length > 0);
  }, [groups, normalizedQuery, options]);
  const hasMatches = menuGroups.some((group) => group.options.length > 0);
  const isActive = multiSelect ? selectedValues.length > 0 : value !== null;
  const triggerLabel = multiSelect
    ? selectedValues.length === 0
      ? placeholder
      : selectedValues.length === 1
        ? selectedLabels[0]
        : selectedValues.length === 2
          ? selectedLabels.join(", ")
          : `${selectedLabels.slice(0, 2).join(", ")} +${selectedValues.length - 2}`
    : (selectedOption?.label ?? placeholder);

  function handleSelect(optionValue: string) {
    if (!multiSelect) {
      onChange(value === optionValue ? null : optionValue);
      return;
    }

    const nextValues = selectedValues.includes(optionValue)
      ? selectedValues.filter((entry) => entry !== optionValue)
      : [...selectedValues, optionValue];
    onChange(nextValues);
  }

  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(
            triggerBaseClassName,
            isActive ? triggerActiveClassName : triggerInactiveClassName,
            triggerClassName,
            className,
          )}
        >
          <span className="min-w-0 truncate">{triggerLabel}</span>
          <span className="flex items-center gap-2">
            {isActive && (
              <span className="rounded-[4px] bg-white/70 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-neutral-600 dark:bg-neutral-700 dark:text-neutral-200">
                {multiSelect ? selectedValues.length : "On"}
              </span>
            )}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 flex-shrink-0",
                isActive
                  ? "text-neutral-500 dark:text-neutral-300"
                  : "text-neutral-400",
              )}
              strokeWidth={1}
            />
          </span>
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          forceMount
          sideOffset={6}
          align="start"
          collisionPadding={12}
          onCloseAutoFocus={() => setQuery("")}
          className="dropdown-surface-motion z-[80] min-w-[240px] max-w-[320px] overflow-hidden rounded-[4px] border border-neutral-200 bg-white p-1.5 outline-none dark:border-neutral-700 dark:bg-neutral-900"
        >
          {showSearch && (
            <div className="px-1 pb-2">
              <div className="flex items-center gap-2 rounded-[4px] border border-neutral-200 bg-neutral-50 px-3 py-2 text-neutral-500 focus-within:border-neutral-300 focus-within:bg-white dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400 dark:focus-within:border-neutral-700">
                <Search
                  className="h-3.5 w-3.5 flex-shrink-0"
                  strokeWidth={1}
                />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder={`Search ${placeholder.toLowerCase()}`}
                  className="w-full bg-transparent text-[13px] text-neutral-700 outline-none placeholder:text-neutral-400 dark:text-neutral-200 dark:placeholder:text-neutral-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="rounded-full p-0.5 text-neutral-400 transition-colors hover:bg-neutral-200 hover:text-neutral-600 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                  >
                    <X className="h-3 w-3" strokeWidth={1} />
                  </button>
                )}
              </div>
            </div>
          )}

          {nullable && (
            <>
              <DropdownMenu.Item
                onSelect={() => onChange(null)}
                className={cn(
                  itemClassName,
                  "mb-1 text-neutral-500 data-[highlighted]:text-neutral-900 dark:text-neutral-400 dark:data-[highlighted]:text-neutral-100",
                )}
              >
                <span>{resolvedAnyLabel}</span>
                {(!multiSelect
                  ? value === null
                  : selectedValues.length === 0) && (
                  <span className="absolute right-3 flex items-center text-neutral-500 dark:text-neutral-400">
                    <Check className="h-3.5 w-3.5" strokeWidth={1} />
                  </span>
                )}
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-neutral-200 dark:bg-neutral-800" />
            </>
          )}

          {!hasMatches && (
            <div className="px-3 py-6 text-center text-[12px] text-neutral-400 dark:text-neutral-500">
              No matches for “{query.trim()}”
            </div>
          )}

          {hasMatches &&
            menuGroups.map((group, groupIndex) => (
              <div key={group.label ?? `group-${groupIndex}`}>
                {groupIndex > 0 && (
                  <DropdownMenu.Separator className="my-1 h-px bg-neutral-200 dark:bg-neutral-800" />
                )}
                {group.label && (
                  <div className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.12em] text-neutral-400 dark:text-neutral-500">
                    {group.label}
                  </div>
                )}
                {group.options.map((option) => {
                  const isSelected = multiSelect
                    ? selectedValues.includes(option.value)
                    : option.value === value;

                  return (
                    <DropdownMenu.Item
                      key={option.value}
                      onSelect={(event) => {
                        if (multiSelect) event.preventDefault();
                        handleSelect(option.value);
                      }}
                      className={itemClassName}
                    >
                      <span className="inline-flex items-center gap-2">
                        {option.icon ? (
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {option.icon}
                          </span>
                        ) : null}
                        <span>{option.label}</span>
                      </span>
                      {isSelected && (
                        <span className="absolute right-3 flex items-center text-neutral-500 dark:text-neutral-400">
                          <Check className="h-3.5 w-3.5" strokeWidth={1} />
                        </span>
                      )}
                    </DropdownMenu.Item>
                  );
                })}
              </div>
            ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
