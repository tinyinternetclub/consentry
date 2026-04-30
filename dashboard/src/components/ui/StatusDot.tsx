const dotColors: Record<string, string> = {
  pending: 'bg-amber-400',
  allow_once: 'bg-emerald-400',
  allow_session: 'bg-teal-400',
  deny: 'bg-red-400',
  denied: 'bg-red-400',
  active: 'bg-emerald-400',
  completed: 'bg-slate-400',
  errored: 'bg-red-400',
};

interface StatusDotProps {
  status: string;
  pulse?: boolean;
  className?: string;
}

export default function StatusDot({ status, pulse = false, className = '' }: StatusDotProps) {
  const color = dotColors[status] || 'bg-slate-300';

  return (
    <span className={`relative inline-flex h-2 w-2 ${className}`}>
      {pulse && (
        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${color}`} />
      )}
      <span className={`relative inline-flex rounded-full h-2 w-2 ${color}`} />
    </span>
  );
}
