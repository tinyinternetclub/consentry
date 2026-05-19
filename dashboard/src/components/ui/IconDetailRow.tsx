import type { ElementType, ReactNode } from "react";
import { cn } from "../../lib/utils";

interface IconDetailRowProps {
  icon: ElementType;
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  iconStrokeWidth?: number;
  iconClassName?: string;
  iconBoxClassName?: string;
  className?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}

export default function IconDetailRow({
  icon: Icon,
  title,
  description,
  badge,
  iconStrokeWidth = 1.5,
  iconClassName,
  iconBoxClassName,
  className,
  titleClassName,
  descriptionClassName,
}: IconDetailRowProps) {
  return (
    <div className={cn("flex items-start gap-4", className)}>
      <div
        className={cn(
          "flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[4px] bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400",
          iconBoxClassName,
        )}
      >
        <Icon
          className={cn("h-5 w-5", iconClassName)}
          strokeWidth={iconStrokeWidth}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <div
            className={cn(
              "text-sm font-semibold text-neutral-900 dark:text-neutral-100",
              titleClassName,
            )}
          >
            {title}
          </div>
          {badge}
        </div>
        {description ? (
          <div
            className={cn(
              "mt-1 text-xs font-normal leading-relaxed text-neutral-500 dark:text-neutral-400",
              descriptionClassName,
            )}
          >
            {description}
          </div>
        ) : null}
      </div>
    </div>
  );
}
