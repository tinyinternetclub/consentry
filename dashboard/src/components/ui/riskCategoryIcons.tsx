import {
  CircleHelp,
  Clock3,
  Folder,
  Globe,
  Minus,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import { formatLabel } from "../../lib/utils";

export type DecisionRiskCategory =
  | "filesystem_path"
  | "network_target"
  | "shell_command"
  | "persistence_schedule"
  | "unknown"
  | "none";

const CATEGORY_ICONS: Record<DecisionRiskCategory, LucideIcon> = {
  filesystem_path: Folder,
  network_target: Globe,
  shell_command: Terminal,
  persistence_schedule: Clock3,
  unknown: CircleHelp,
  none: Minus,
};

export function getDecisionRiskCategoryIcon(category?: string | null): LucideIcon | null {
  if (!category) return null;
  const normalized = category.toLowerCase() as DecisionRiskCategory;
  return CATEGORY_ICONS[normalized] ?? null;
}

export function getDecisionRiskCategoryLabel(category?: string | null): string {
  if (!category) return "";
  return formatLabel(category);
}
