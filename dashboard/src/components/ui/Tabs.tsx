import { useRef, useEffect, useLayoutEffect, useState, useCallback } from "react";

interface TabsProps {
  steps: string[];
  currentStep: number;
  isReachable: (i: number) => boolean;
  onStepClick: (i: number) => void;
}

interface IndicatorState {
  left: number;
  width: number;
}

export default function Tabs({
  steps,
  currentStep,
  isReachable,
  onStepClick,
}: TabsProps) {
  const navRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState<IndicatorState>({ left: 0, width: 0 });
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateIndicator = useCallback(() => {
    const btn = tabRefs.current[currentStep];
    if (!btn) return;

    setIndicator({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
    });
  }, [currentStep]);

  useLayoutEffect(() => {
    updateIndicator();
  }, [updateIndicator]);

  useEffect(() => {
    const nav = navRef.current;
    const btn = tabRefs.current[currentStep];
    if (!nav || !btn) return;

    const handleResize = () => updateIndicator();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(nav);
    resizeObserver.observe(btn);
    window.addEventListener("resize", handleResize);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [currentStep, updateIndicator]);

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

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    const updateScrollState = () => {
      setCanScrollRight(node.scrollLeft + node.clientWidth < node.scrollWidth - 1);
    };

    updateScrollState();
    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(node);
    node.addEventListener("scroll", updateScrollState);

    return () => {
      resizeObserver.disconnect();
      node.removeEventListener("scroll", updateScrollState);
    };
  }, [steps]);

  return (
    <div className="relative">
      {canScrollRight && (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-16 bg-gradient-to-r from-transparent to-neutral-50 dark:to-neutral-950" />
      )}
      <div ref={scrollRef} className="overflow-x-auto scrollbar-thin">
        <nav
          ref={navRef}
          className="relative flex items-end gap-2 md:gap-4"
          style={{ minWidth: "max-content" }}
        >
          <div className="absolute bottom-0 left-0 right-0 h-px bg-neutral-200 dark:bg-neutral-800" />
          {steps.length > 1 && (
            <span
              className="absolute bottom-0 h-[2px] bg-neutral-900 dark:bg-neutral-100 transition-all duration-200 ease-out"
              style={{ left: indicator.left, width: indicator.width }}
            />
          )}
          {steps.map((label, i) => {
            const reachable = isReachable(i);
            return (
              <button
                key={label}
                ref={(el) => { tabRefs.current[i] = el; }}
                onClick={() => { if (reachable) onStepClick(i); }}
                disabled={!reachable}
                className={`relative px-1 pb-2.5 transition-colors font-normal leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px] ${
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
    </div>
  );
}
