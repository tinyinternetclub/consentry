import { useRef, useEffect } from "react";

interface StepTabsProps {
  steps: string[];
  currentStep: number;
  isReachable: (i: number) => boolean;
  onStepClick: (i: number) => void;
}

export default function StepTabs({
  steps,
  currentStep,
  isReachable,
  onStepClick,
}: StepTabsProps) {
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (navRef.current) {
      const buttons = navRef.current.querySelectorAll("button");
      const currentButton = buttons[currentStep];
      if (currentButton) {
        currentButton.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
          inline: "center",
        });
      }
    }
  }, [currentStep]);

  return (
    <div className="overflow-x-auto scrollbar-thin mt-4">
      <nav
        ref={navRef}
        className="relative flex items-end gap-7"
        style={{ minWidth: "max-content" }}
      >
        <div className="absolute bottom-0 left-0 right-0 h-px bg-neutral-100 dark:bg-neutral-800 opacity-0" />
        {steps.map((label, i) => {
          const reachable = isReachable(i);
          return (
            <button
              key={label}
              onClick={() => {
                if (reachable) onStepClick(i);
              }}
              disabled={!reachable}
              className={`relative text-[13px] pb-0  md:pb-1.5 leading-7 md:leading-5 transition-colors ${
                i === currentStep
                  ? "font-normal text-neutral-900 dark:text-neutral-100"
                  : "font-normal " +
                    (reachable
                      ? "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 cursor-pointer"
                      : "text-neutral-500 dark:text-neutral-600 cursor-default")
              }`}
            >
              {label}
              {i === currentStep && (
                <span className="absolute -bottom-[1px] left-0 right-0 h-[2px] bg-neutral-900 dark:bg-neutral-100" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}