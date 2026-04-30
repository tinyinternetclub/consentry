import { ReactNode } from 'react';

interface StatCardProps {
  icon: ReactNode;
  label: string;
  count: number;
  countClassName?: string;
}

export default function StatCard({ icon, label, count, countClassName }: StatCardProps) {
  return (
    <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-4">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{label}</span>
      </div>
      <div className={`text-3xl font-light ${countClassName ?? 'text-neutral-900 dark:text-neutral-100'}`}>{count}</div>
    </div>
  );
}
