import { Info } from 'lucide-react';
import Tooltip from './Tooltip';

interface Props {
  text: string;
}

export default function InfoTooltip({ text }: Props) {
  return (
    <Tooltip content={text} className="w-52">
      <button
        type="button"
        aria-label="More information"
        className="inline-flex items-center rounded-sm text-neutral-400 transition-colors hover:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:text-neutral-600 dark:hover:text-neutral-500 dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950"
      >
        <Info className="h-3 w-3 cursor-help" />
      </button>
    </Tooltip>
  );
}
