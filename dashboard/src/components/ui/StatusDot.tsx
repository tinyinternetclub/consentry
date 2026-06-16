import { usePalette } from '../../context/PaletteContext';

type DotKey = 'allow' | 'allowSession' | 'deny' | 'pending' | 'completed';

const STATUS_KEY_MAP: Record<string, DotKey> = {
  allow:         'allow',
  allowed:       'allow',
  allow_once:    'allow',
  allowed_once:  'allow',
  allow_session: 'allowSession',
  allowed_session: 'allowSession',
  active:        'allow',
  approved:      'allow',
  approved_session: 'allowSession',
  require_consent: 'pending',
  requires_consent: 'pending',
  blocked:       'deny',
  deny:          'deny',
  denied:        'deny',
  errored:       'deny',
  pending:       'pending',
  completed:     'completed',
};

interface StatusDotProps {
  status: string;
  pulse?: boolean;
  className?: string;
}

export default function StatusDot({ status, pulse = false, className = '' }: StatusDotProps) {
  const { theme } = usePalette();
  const key = STATUS_KEY_MAP[status];
  const color = key ? theme.dot[key] : 'bg-neutral-300';

  return (
    <span className={`relative inline-flex h-2 w-2 ${className}`}>
      {pulse && (
        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${color}`} />
      )}
      <span className={`relative inline-flex rounded-full h-2 w-2 ${color}`} />
    </span>
  );
}
