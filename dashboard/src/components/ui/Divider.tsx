import { cn } from '../../lib/utils';

export default function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-neutral-200 dark:bg-neutral-800', className)} />;
}
