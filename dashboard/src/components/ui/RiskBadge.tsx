import { ShieldCheck, AlertCircle, AlertTriangle, ShieldX } from 'lucide-react';
import { usePalette } from '../../context/PaletteContext';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export const RISK_LEVEL_ICONS: Record<RiskLevel, React.ElementType> = {
  low:      ShieldCheck,
  medium:   AlertCircle,
  high:     AlertTriangle,
  critical: ShieldX,
};

export default function RiskBadge({ risk }: { risk: RiskLevel }) {
  const { theme } = usePalette();
  const Icon = RISK_LEVEL_ICONS[risk];
  return (
    <span className={`inline-flex min-h-6 items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs leading-none font-medium capitalize ${theme.risk[risk]}`}>
      <Icon size={12} strokeWidth={1.9} aria-hidden="true" />
      {risk}
    </span>
  );
}
