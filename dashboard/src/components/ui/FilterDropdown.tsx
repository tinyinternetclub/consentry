import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatLabel } from '../../lib/utils';

interface FilterDropdownProps {
  label: string;
  options: string[];
  value?: string | null;
  onChange?: (value: string | null) => void;
}

export default function FilterDropdown({ label, options, value, onChange }: FilterDropdownProps) {
  const controlled = onChange !== undefined;
  const [localSelected, setLocalSelected] = useState<string | null>(null);
  const selected = controlled ? (value ?? null) : localSelected;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  function select(opt: string | null) {
    if (controlled) onChange!(opt);
    else setLocalSelected(opt);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-500 dark:text-neutral-400 hover:border-neutral-300 dark:hover:border-neutral-600 hover:text-neutral-700 dark:hover:text-neutral-300 transition-colors bg-white dark:bg-neutral-900"
      >
        {selected ? formatLabel(selected) : label}
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={1.5} />
      </button>

      {open && (
        <div className="absolute right-0 mt-1 z-10 min-w-[120px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-md shadow-md py-1">
          {selected !== null && (
            <button
              onClick={() => select(null)}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-400 dark:text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
            >
              Clear
            </button>
          )}
          {options.map((opt) => (
            <button
              key={opt}
              onClick={() => select(opt)}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${
                selected === opt
                  ? 'text-neutral-900 dark:text-neutral-100 font-medium bg-neutral-50 dark:bg-neutral-800'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              {formatLabel(opt)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
