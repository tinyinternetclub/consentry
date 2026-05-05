import { useState, useRef, useEffect, type ElementType, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface DropdownOption {
  label: string;
  value: string;
  icon?: ElementType;
}

interface DropdownMenuProps {
  value: string | null;
  options: DropdownOption[];
  onChange: (value: string | null) => void;
  /** Show a "Clear" item and allow null value */
  nullable?: boolean;
  /** Label shown in trigger when value is null */
  placeholder?: string;
  /** 'sm' renders a small pill trigger (for filter bars); 'default' is the standard size */
  size?: 'sm' | 'default';
  /** Show a small dot next to the selected item (e.g. ThemeToggle) */
  showSelectedDot?: boolean;
  /** Completely replaces the trigger button's inner content (hides label + chevron) */
  triggerContent?: ReactNode;
  triggerClassName?: string;
}

const itemBase = 'w-full flex items-center gap-2.5 px-3 py-2 text-[13px] transition-colors text-left';
const itemActive = 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white';
const itemInactive =
  'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 hover:text-neutral-900 dark:hover:text-white';

const triggerSm =
  'flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-500 dark:text-neutral-400 hover:border-neutral-300 dark:hover:border-neutral-600 hover:text-neutral-700 dark:hover:text-neutral-300 transition-colors';

const triggerDefault =
  'flex items-center gap-2 px-3 py-1.5 text-[13px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors';

export default function DropdownMenu({
  value,
  options,
  onChange,
  nullable = false,
  placeholder,
  size = 'default',
  showSelectedDot = false,
  triggerContent,
  triggerClassName,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const selectedLabel = value !== null
    ? (options.find((o) => o.value === value)?.label ?? value)
    : (placeholder ?? 'Select');

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={triggerClassName ?? (size === 'sm' ? triggerSm : triggerDefault)}
      >
        {triggerContent ?? (
          <>
            <span>{selectedLabel}</span>
            <ChevronDown
              className={`w-3 h-3 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`}
              strokeWidth={1.5}
            />
          </>
        )}
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1.5 z-50 min-w-[140px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden">
          {nullable && value !== null && (
            <button
              onClick={() => { onChange(null); setOpen(false); }}
              className={`${itemBase} text-neutral-400 dark:text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 hover:text-neutral-600 dark:hover:text-neutral-300`}
              role="menuitem"
            >
              Clear
            </button>
          )}
          {options.map((opt) => {
            const Icon = opt.icon;
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`${itemBase} ${isSelected ? itemActive : itemInactive}`}
                role="menuitem"
              >
                {Icon && <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />}
                <span>{opt.label}</span>
                {showSelectedDot && isSelected && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
