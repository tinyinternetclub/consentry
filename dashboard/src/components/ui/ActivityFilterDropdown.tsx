import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

interface ActivityFilterOption {
  label: string;
  value: string;
}

interface ActivityFilterGroup {
  label?: string;
  options: ActivityFilterOption[];
}

interface ActivityFilterDropdownProps {
  value: string | null;
  options: ActivityFilterOption[];
  groups?: ActivityFilterGroup[];
  onChange: (value: string | null) => void;
  placeholder?: string;
  nullable?: boolean;
  className?: string;
  triggerClassName?: string;
}

const triggerBaseClassName =
  "inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-500 transition-colors hover:border-neutral-300 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-300 dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950";

const itemClassName =
  "relative flex cursor-default select-none items-center rounded-md py-2 pl-3 pr-8 text-[13px] text-neutral-600 outline-none transition-colors data-[highlighted]:bg-neutral-100 data-[highlighted]:text-neutral-900 dark:text-neutral-400 dark:data-[highlighted]:bg-neutral-800/80 dark:data-[highlighted]:text-white";

export default function ActivityFilterDropdown({
  value,
  options,
  groups,
  onChange,
  placeholder = "Select",
  nullable = false,
  className,
  triggerClassName,
}: ActivityFilterDropdownProps) {
  const groupedOptions = groups?.flatMap((group) => group.options) ?? options;
  const selectedOption = groupedOptions.find((option) => option.value === value);
  const showClear = nullable && value !== null;
  const menuGroups = groups ?? [{ options }];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(triggerBaseClassName, triggerClassName, className)}
        >
          <span>{selectedOption?.label ?? placeholder}</span>
          <ChevronDown className="h-3 w-3 text-neutral-400" strokeWidth={1.5} />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={6}
          align="start"
          collisionPadding={12}
          className="z-[80] min-w-[220px] overflow-hidden rounded-lg border border-neutral-200 bg-white p-1 shadow-xl outline-none dark:border-neutral-700 dark:bg-neutral-900"
        >
          {showClear && (
            <>
              <DropdownMenu.Item
                onSelect={() => onChange(null)}
                className={cn(
                  itemClassName,
                  "text-neutral-400 dark:text-neutral-500 dark:data-[highlighted]:text-neutral-200",
                )}
              >
                Clear
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-neutral-200 dark:bg-neutral-800" />
            </>
          )}

          {menuGroups.map((group, groupIndex) => (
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
                const isSelected = option.value === value;

                return (
                  <DropdownMenu.Item
                    key={option.value}
                    onSelect={() => onChange(option.value)}
                    className={itemClassName}
                  >
                    <span>{option.label}</span>
                    {isSelected && (
                      <span className="absolute right-3 flex items-center text-neutral-500 dark:text-neutral-400">
                        <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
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
