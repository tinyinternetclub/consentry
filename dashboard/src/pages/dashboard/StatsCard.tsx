import type { LucideIcon } from "lucide-react";

interface StatsCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  valueColor?: "amber" | "neutral";
}

export default function StatsCard({
  label,
  value,
  icon: Icon,
  valueColor = "neutral",
}: StatsCardProps) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <Icon
          className="w-5 h-5 text-neutral-500 dark:text-neutral-400"
          strokeWidth={1.5}
        />
        <span className="text-sm font-normal text-neutral-500 dark:text-neutral-400">
          {label}
        </span>
      </div>
      <div
        className={`text-3xl font-light ${
          valueColor === "amber"
            ? "text-amber-500 dark:text-amber-400"
            : "text-neutral-900 dark:text-neutral-100"
        }`}
      >
        {value}
      </div>
    </div>
  );
}
