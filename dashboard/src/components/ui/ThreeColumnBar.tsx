import { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface Column {
  content: ReactNode;
}

interface ThreeColumnBarProps {
  columns: [Column, Column, Column];
  /** Extra classes on the outer wrapper (e.g. border, background) */
  className?: string;
  /** Vertical padding class applied to each column, default py-8 */
  columnPadding?: string;
}

export default function ThreeColumnBar({ columns, className = '', columnPadding = 'py-8' }: ThreeColumnBarProps) {
  const colClass = [
    `${columnPadding} pr-6`,
    `${columnPadding} sm:px-6 sm:border-l border-t sm:border-t-0 border-neutral-200 dark:border-neutral-800 pt-8 sm:pt-0`,
    `${columnPadding} sm:px-6 sm:border-l border-t sm:border-t-0 border-neutral-200 dark:border-neutral-800 pt-8 sm:pt-0`,
  ];

  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-3 py-8 gap-8 sm:gap-0', className)}>
      {columns.map((col, i) => (
        <div key={i} className={colClass[i]}>
          {col.content}
        </div>
      ))}
    </div>
  );
}
