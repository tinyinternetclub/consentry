import type { ElementType, ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: ReactNode;
  action?: ReactNode;
  size?: "default" | "lg";
  className?: string;
  icon?: ElementType | ReactNode;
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

function PalmIllustration() {
  return (
    <svg
      viewBox="384 444 488 866"
      className="h-12 w-auto text-neutral-300/80 dark:text-neutral-700/80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g
        className="empty-state-illustration-trunk"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 1278V824" />
      </g>
      <g
        className="empty-state-illustration-branch empty-state-illustration-branch-1"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 858C612 729 672 621 792 540" />
      </g>
      <g
        className="empty-state-illustration-branch empty-state-illustration-branch-2"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 858C612 726 573 612 495 479" />
      </g>
      <g
        className="empty-state-illustration-branch empty-state-illustration-branch-3"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 858C612 728 621 613 656 462" />
      </g>
      <g
        className="empty-state-illustration-branch empty-state-illustration-branch-4"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 858C612 738 702 644 850 615" />
      </g>
      <g
        className="empty-state-illustration-branch empty-state-illustration-branch-5"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 858C612 723 540 643 406 590" />
      </g>
      <g
        className="empty-state-illustration-accent empty-state-illustration-accent-first"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 1278C626 1189 667 1117 734 1062" />
      </g>
      <g
        className="empty-state-illustration-accent empty-state-illustration-accent-second"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M612 1278C604 1206 566 1147 499 1101" />
      </g>
    </svg>
  );
}

export default function EmptyState({
  title,
  description,
  action,
  size = "default",
  className = "",
  icon,
}: EmptyStateProps) {
  if (size === "lg") {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 px-4 py-8 ${className}`}
      >
        <div className="empty-state-illustration">
          <PalmIllustration />
        </div>
        <div className="pt-3 max-w-sm text-center">
          <p className="text-[13px] font-medium text-neutral-500 dark:text-neutral-400">
            {title}
          </p>
          <p className="mt-2.5 text-[12px] text-neutral-400 dark:text-neutral-500">
            {description}
          </p>
        </div>
        {action && <div className="mt-1">{action}</div>}
      </div>
    );
  }

  const renderedIcon = icon
    ? isComponent(icon)
      ? (() => {
          const Icon = icon as ElementType;
          return (
            <Icon className="w-6 h-6 text-neutral-400 dark:text-neutral-500" />
          );
        })()
      : icon
    : null;

  return (
    <div
      className={`flex flex-col items-center justify-center py-16 px-4 ${className}`}
    >
      {renderedIcon && (
        <div className="empty-state-illustration mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-100 dark:bg-neutral-800">
          {renderedIcon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-1">
        {title}
      </h3>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 text-center max-w-sm">
        {description}
      </p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
