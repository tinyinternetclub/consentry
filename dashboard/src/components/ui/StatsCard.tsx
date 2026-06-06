import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Typography } from "../../components/ui/Typography";
import { useReducedMotion } from "../../context/ReducedMotionContext";

interface StatsCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  valueColor?: "amber" | "neutral";
}

function AnimatedNumber({ value }: { value: number | string }) {
  const { reduceMotion } = useReducedMotion();
  const numericValue = typeof value === "number" ? value : Number(value);
  const isNumeric = Number.isFinite(numericValue);
  const [displayValue, setDisplayValue] = useState(isNumeric ? 0 : value);

  useEffect(() => {
    if (!isNumeric) {
      setDisplayValue(value);
      return;
    }

    if (reduceMotion) {
      setDisplayValue(numericValue);
      return;
    }

    const duration = 700;
    const start = performance.now();

    const frame = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(numericValue * eased));

      if (progress < 1) {
        window.requestAnimationFrame(frame);
      }
    };

    const animationId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(animationId);
  }, [isNumeric, numericValue, reduceMotion, value]);

  return <>{displayValue}</>;
}

export default function StatsCard({
  label,
  value,
  icon: Icon,
  valueColor = "neutral",
}: StatsCardProps) {
  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 mb-3">
        <Icon
          className="w-5 h-5 shrink-0 text-neutral-500 dark:text-neutral-400"
          strokeWidth={1}
        />
        <Typography variant="muted" as="span" className="whitespace-nowrap">
          <span className="sm:hidden">
            {label.split(" ").slice(0, -1).join(" ")}
            <br />
            {label.split(" ").slice(-1)[0]}
          </span>
          <span className="hidden sm:inline">{label}</span>
        </Typography>
      </div>
      <Typography
        variant="stat"
        className={valueColor === "amber" ? "text-status-amber" : ""}
      >
        <AnimatedNumber value={value} />
      </Typography>
    </div>
  );
}
