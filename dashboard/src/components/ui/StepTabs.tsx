import { useRef, useEffect, useLayoutEffect, useState } from "react";

interface StepTabsProps {
  steps: string[];
  currentStep: number;
  isReachable: (i: number) => boolean;
  onStepClick: (i: number) => void;
}

interface IndicatorState {
  left: number;
  width: number;
}

export default function StepTabs({
  steps,
  currentStep,
  isReachable,
  onStepClick,
}: StepTabsProps) {
  const navRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState<IndicatorState>({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const btn = tabRefs.current[currentStep];
    if (btn) {
      const nav = navRef.current;
      const navLeft = nav ? nav.getBoundingClientRect().left : 0;
      const btnRect = btn.getBoundingClientRect();
      setIndicator({
        left: btnRect.left - navLeft + (nav?.scrollLeft ?? 0),
        width: btnRect.width,
      });
    }
  }, [currentStep]);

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
    <div className="overflow-x-auto scrollbar-thin">
      <nav
        ref={navRef}
        className="relative flex items-end gap-7"
        style={{ minWidth: "max-content" }}
      >
        <div className="absolute bottom-0 left-0 right-0 h-px bg-neutral-200 dark:bg-neutral-800" />
        <span
          className="absolute bottom-0 h-[2px] bg-neutral-900 dark:bg-neutral-100 transition-all duration-200 ease-out"
          style={{ left: indicator.left, width: indicator.width }}
        />
        {steps.map((label, i) => {
          const reachable = isReachable(i);
          return (
            <button
              key={label}
              ref={(el) => { tabRefs.current[i] = el; }}
              onClick={() => { if (reachable) onStepClick(i); }}
              disabled={!reachable}
              className={`relative pb-2.5 transition-colors font-normal leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px] ${
                i === currentStep
                  ? "text-neutral-900 dark:text-neutral-100"
                  : reachable
                    ? "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 cursor-pointer"
                    : "text-neutral-500 dark:text-neutral-600 cursor-default"
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
