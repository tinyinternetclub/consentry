import { useState, type ElementType, type ReactNode } from "react";
import * as RadixDropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

export interface DropdownOption {
  label: string;
  value: string;
  icon?: ElementType;
}

interface DropdownMenuProps {
  value: string | null;
  options: DropdownOption[];
  onChange: (value: string | null) => void;
  nullable?: boolean;
  placeholder?: string;
  size?: "sm" | "default";
  triggerVariant?: "default" | "unstyled";
  contentClassName?: string;
  showSelectedDot?: boolean;
  triggerContent?: ReactNode;
  triggerClassName?: string;
}

const itemBaseClassName =
  "relative flex cursor-default select-none items-center gap-2.5 rounded-lg py-2.5 pl-3 pr-9 text-[13px] outline-none transition-colors data-[highlighted]:bg-neutral-100 data-[highlighted]:text-neutral-900 dark:data-[highlighted]:bg-neutral-800/80 dark:data-[highlighted]:text-white";

const itemSelectedClassName = "text-neutral-900 dark:text-white";
const itemInactiveClassName = "text-neutral-600 dark:text-neutral-400";

const triggerSmClassName =
  "flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-500 transition-colors hover:border-neutral-300 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-300 dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950";

const triggerDefaultClassName =
  "flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-[13px] text-neutral-700 transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950";

export default function DropdownMenu({
  value,
  options,
  onChange,
  nullable = false,
  placeholder,
  size = "default",
  triggerVariant = "default",
  contentClassName,
  showSelectedDot = false,
  triggerContent,
  triggerClassName,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const selectedLabel =
    value !== null
      ? (options.find((option) => option.value === value)?.label ?? value)
      : (placeholder ?? "Select");

  return (
    <RadixDropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <RadixDropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(
            triggerVariant === "unstyled"
              ? null
              : size === "sm"
                ? triggerSmClassName
                : triggerDefaultClassName,
            triggerClassName,
          )}
        >
          {triggerContent ?? (
            <>
              <span>{selectedLabel}</span>
              <ChevronDown
                className="h-3 w-3 text-neutral-400"
                strokeWidth={1.5}
              />
            </>
          )}
        </button>
      </RadixDropdownMenu.Trigger>

      <RadixDropdownMenu.Portal>
        <RadixDropdownMenu.Content
          forceMount
          sideOffset={6}
          align="end"
          collisionPadding={12}
          className={cn(
            "dropdown-surface-motion z-[400] min-w-[220px] max-w-[calc(100vw-24px)] overflow-hidden rounded-lg border border-neutral-200 bg-white p-1.5 outline-none dark:border-neutral-700 dark:bg-neutral-900",
            contentClassName,
          )}
        >
          {nullable && (
            <RadixDropdownMenu.Item
              onSelect={() => onChange(null)}
              className={cn(
                itemBaseClassName,
                value === null ? itemSelectedClassName : itemInactiveClassName,
              )}
            >
              <span>{placeholder ?? "Clear"}</span>
              {value === null && (
                <span className="absolute right-3 flex items-center text-neutral-500 dark:text-neutral-400">
                  <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
              )}
            </RadixDropdownMenu.Item>
          )}

          {nullable && options.length > 0 && (
            <RadixDropdownMenu.Separator className="my-1 h-px bg-neutral-200 dark:bg-neutral-800" />
          )}

          {options.map((option) => {
            const Icon = option.icon;
            const isSelected = option.value === value;

            return (
              <RadixDropdownMenu.Item
                key={option.value}
                onSelect={() => onChange(option.value)}
                className={cn(
                  itemBaseClassName,
                  isSelected ? itemSelectedClassName : itemInactiveClassName,
                )}
              >
                {Icon && (
                  <Icon
                    className="h-4 w-4 flex-shrink-0"
                    strokeWidth={1.5}
                  />
                )}
                <span>{option.label}</span>
                {showSelectedDot && isSelected ? (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                ) : isSelected ? (
                  <span className="absolute right-3 flex items-center text-neutral-500 dark:text-neutral-400">
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                ) : null}
              </RadixDropdownMenu.Item>
            );
          })}
        </RadixDropdownMenu.Content>
      </RadixDropdownMenu.Portal>
    </RadixDropdownMenu.Root>
  );
}
