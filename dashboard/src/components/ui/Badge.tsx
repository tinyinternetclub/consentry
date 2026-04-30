import type { RiskLevel } from '../../types';

const riskColors: Record<RiskLevel, string> = {
  low: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  medium: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  high: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  critical: 'bg-red-50 text-red-700 ring-red-600/20',
};

const statusColors: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  allow_once: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  allow_session: 'bg-teal-50 text-teal-700 ring-teal-600/20',
  deny: 'bg-red-50 text-red-700 ring-red-600/20',
  denied: 'bg-red-50 text-red-700 ring-red-600/20',
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  completed: 'bg-slate-50 text-slate-600 ring-slate-500/20',
  errored: 'bg-red-50 text-red-700 ring-red-600/20',
  trusted: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  limited: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  untrusted: 'bg-red-50 text-red-700 ring-red-600/20',
};

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'risk' | 'status' | 'neutral';
  level?: RiskLevel;
  status?: string;
  className?: string;
}

export default function Badge({ children, variant = 'neutral', level, status, className = '' }: BadgeProps) {
  let colorClasses = 'bg-slate-50 text-slate-600 ring-slate-500/20';

  if (variant === 'risk' && level) {
    colorClasses = riskColors[level] || colorClasses;
  } else if (variant === 'status' && status) {
    colorClasses = statusColors[status] || colorClasses;
  }

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${colorClasses} ${className}`}
    >
      {children}
    </span>
  );
}
