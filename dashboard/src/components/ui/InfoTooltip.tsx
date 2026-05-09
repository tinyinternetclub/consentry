import { Info } from 'lucide-react';

interface Props {
  text: string;
}

export default function InfoTooltip({ text }: Props) {
  return (
    <span
      className="relative group inline-flex items-center"
      tabIndex={0}
      aria-label={text}
    >
      <Info className="w-3 h-3 text-neutral-400 dark:text-neutral-600 cursor-help" />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 rounded-lg
          bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900
          text-[11px] leading-relaxed px-2.5 py-2 shadow-lg
          opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 z-50"
      >
        {text}
        <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-neutral-900 dark:border-t-neutral-100" />
      </span>
    </span>
  );
}
