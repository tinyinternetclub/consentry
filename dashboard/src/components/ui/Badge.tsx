import type { RiskLevel } from '../../types';
import { usePalette } from '../../context/PaletteContext';

const STATUS_KEY_MAP: Record<string, 'allow' | 'allowSession' | 'deny' | 'pending' | 'completed' | 'expired' | 'limited'> = {
  allow_once:    'allow',
  allow_session: 'allowSession',
  active:        'allow',
  trusted:       'allow',
  deny:          'deny',
  denied:        'deny',
  errored:       'deny',
  untrusted:     'deny',
  pending:       'pending',
  completed:     'completed',
  expired:       'expired',
  limited:       'limited',
};

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'risk' | 'status' | 'neutral';
  level?: RiskLevel;
  status?: string;
  className?: string;
  title?: string;
}

export default function Badge({ children, variant = 'neutral', level, status, className = '', title }: BadgeProps) {
  const { theme } = usePalette();
  const neutral = theme.neutral;

  let colorClasses = neutral;

  if (variant === 'risk' && level) {
    colorClasses = theme.risk[level] || neutral;
  } else if (variant === 'status' && status) {
    const key = STATUS_KEY_MAP[status];
    colorClasses = key ? (theme.status[key] || neutral) : neutral;
  }

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${colorClasses} ${className}`}
      title={title}
    >
      {children}
    </span>
  );
}
