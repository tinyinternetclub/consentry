import { Typography } from './Typography';

interface PanelProps {
  title?: string;
  hint?: string;
  children?: React.ReactNode;
  className?: string;
}

export default function Panel({ title, hint, children, className }: PanelProps) {
  return (
    <div className={`rounded-[4px] border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-4 pt-5 pb-4 ${className ?? ''}`}>
      {(title || hint) && (
        <div className="mb-4 space-y-1.5 border-b border-neutral-200/80 dark:border-neutral-800/80 pb-4">
          {title && (
            <Typography variant="small" uppercase className="tracking-wider text-neutral-500 dark:text-neutral-500">
              {title}
            </Typography>
          )}
          {hint && (
            <Typography variant="muted" size="sm" className="leading-relaxed text-neutral-500 dark:text-neutral-600">
              {hint}
            </Typography>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
