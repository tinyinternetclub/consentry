import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  useClick,
  useDismiss,
  useRole,
  useInteractions,
  FloatingPortal,
} from '@floating-ui/react';

export interface DropdownOption {
  label: string;
  value: string;
}

interface DropdownMenuProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  triggerClassName?: string;
}

const itemBase = 'w-full flex items-center px-3 py-2 text-[13px] transition-colors text-left';
const itemActive = 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white';
const itemInactive =
  'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 hover:text-neutral-900 dark:hover:text-white';

export default function DropdownMenu({ value, options, onChange, triggerClassName }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-end',
    middleware: [offset(6), flip(), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  const click = useClick(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: 'menu' });

  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role]);

  const defaultTriggerClass =
    'flex items-center gap-2 px-3 py-1.5 text-[13px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors';

  return (
    <>
      <button
        ref={refs.setReference}
        className={triggerClassName ?? defaultTriggerClass}
        {...getReferenceProps()}
      >
        {options.find((o) => o.value === value)?.label ?? value}
        <ChevronDown className="w-3 h-3 text-neutral-400" strokeWidth={1.5} />
      </button>

      {open && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            className="z-50 w-44 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden"
            {...getFloatingProps()}
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`${itemBase} ${opt.value === value ? itemActive : itemInactive}`}
                role="menuitem"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </FloatingPortal>
      )}
    </>
  );
}
