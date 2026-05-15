import type { ElementType, ReactNode } from "react";

interface EmptyStateProps {
  icon: ElementType | ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  size?: "default" | "lg";
  className?: string;
}

function isComponent(icon: ElementType | ReactNode): icon is ElementType {
  return (
    typeof icon === "function" ||
    (typeof icon === "object" &&
      icon !== null &&
      "$$typeof" in icon &&
      "render" in icon)
  );
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  size = "default",
  className = "",
}: EmptyStateProps) {
  if (size === "lg") {
    return (
      <div
        className={`-mt-8 sm:-mt-4 pt-6 pb-2 sm:pb-4 flex flex-col items-center gap-2 ${className}`}
      >
        <div className="empty-state-illustration">
          {isComponent(icon)
            ? (() => {
                const Icon = icon as ElementType;
                return (
                  <Icon
                    className="h-[72px] w-[72px] text-neutral-300 dark:text-neutral-700"
                    strokeWidth={0.4}
                    aria-hidden="true"
                  />
                );
              })()
            : icon}
        </div>
        <div className="text-center">
          <p className="text-[14px] font-medium text-neutral-500 dark:text-neutral-400">
            {title}
          </p>
          <p className="mt-1 text-[13px] text-neutral-400 dark:text-neutral-500">
            {description}
          </p>
        </div>
        {action && <div className="mt-3">{action}</div>}
      </div>
    );
  }

  const renderedIcon = isComponent(icon)
    ? (() => {
        const Icon = icon as ElementType;
        return (
          <Icon className="w-6 h-6 text-neutral-400 dark:text-neutral-500" />
        );
      })()
    : icon;

  return (
    <div
      className={`flex flex-col items-center justify-center py-16 px-4 ${className}`}
    >
      <div className="empty-state-illustration w-12 h-12 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-4">
        {renderedIcon}
      </div>
      <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-1">
        {title}
      </h3>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 text-center max-w-sm">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
