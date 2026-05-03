export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

const RISK_STYLES: Record<RiskLevel, string> = {
  low: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
  medium: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
  high: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400',
  critical: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-400',
};

export default function RiskBadge({ risk }: { risk: RiskLevel }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-medium capitalize ${RISK_STYLES[risk]}`}>
      {risk}
    </span>
  );
}
