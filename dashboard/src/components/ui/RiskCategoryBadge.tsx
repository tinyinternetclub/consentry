import Badge from "./Badge";
import { getDecisionRiskCategoryIcon, getDecisionRiskCategoryLabel } from "./riskCategoryIcons";

export default function RiskCategoryBadge({ category }: { category: string }) {
  const Icon = getDecisionRiskCategoryIcon(category);
  const label = getDecisionRiskCategoryLabel(category);

  return (
    <Badge variant="neutral" className="rounded-md">
      <span className="inline-flex items-center gap-1.5 leading-none">
        {Icon ? <Icon size={12} strokeWidth={1.75} aria-hidden="true" /> : null}
        {label}
      </span>
    </Badge>
  );
}
