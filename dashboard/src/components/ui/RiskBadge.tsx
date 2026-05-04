import { ShieldCheck, AlertCircle, AlertTriangle, ShieldX } from 'lucide-react';
import { usePalette } from '../../context/PaletteContext';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

const ICONS: Record<RiskLevel, React.ElementType> = {
  low:      ShieldCheck,
  medium:   AlertCircle,
  high:     AlertTriangle,
  critical: ShieldX,
};

export default function RiskBadge({ risk }: { risk: RiskLevel }) {
  const { theme } = usePalette();
  const Icon = ICONS[risk];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[13px] font-medium capitalize ${theme.risk[risk]}`}>
      <Icon size={13} strokeWidth={2} aria-hidden="true" />
      {risk}
    </span>
  );
}
