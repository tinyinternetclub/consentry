import { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface Column {
  content: ReactNode;
}

interface ThreeColumnBarProps {
  columns: [Column, Column, Column];
  /** Extra classes on the outer wrapper (e.g. border, background) */
  className?: string;
  /** Vertical padding class applied to the outer wrapper, default py-8 */
  outerPadding?: string;
  /** Vertical padding class applied to each column, default py-8 */
  columnPadding?: string;
}

export default function ThreeColumnBar({
  columns,
  className = '',
  outerPadding = 'py-8',
  columnPadding = 'py-8',
}: ThreeColumnBarProps) {
  const colClass = [
    `${columnPadding} pr-2 sm:pr-6`,
    `${columnPadding} pl-4 pr-2 sm:pl-6 sm:pr-6 border-l border-neutral-200 dark:border-neutral-800`,
    `${columnPadding} pl-4 pr-2 sm:pl-6 sm:pr-6 border-l border-neutral-200 dark:border-neutral-800`,
  ];

  return (
    <div className={cn('grid grid-cols-3 gap-0', outerPadding, className)}>
      {columns.map((col, i) => (
        <div key={i} className={colClass[i]}>
          {col.content}
        </div>
      ))}
    </div>
  );
}
