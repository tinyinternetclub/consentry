import { useRef, useLayoutEffect } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Button from "./Button";

export type FooterVariant = "full-width" | "split";

interface StickyOnboardingFooterProps {
  variant: FooterVariant;
  onBack?: () => void;
  onNext?: () => void;
  nextDisabled?: boolean;
  backLabel?: string;
  nextLabel?: string;
  showBack?: boolean;
  transitionDirection?: 1 | -1;
  animateVariantChange?: boolean;
}

export default function StickyOnboardingFooter({
  variant,
  onBack,
  onNext,
  nextDisabled = false,
  backLabel = "Previous",
  nextLabel = "Next",
  showBack = true,
  transitionDirection = 1,
  animateVariantChange = false,
}: StickyOnboardingFooterProps) {
  const isFullWidth = variant === "full-width";
  const backShouldShow = showBack && onBack && !isFullWidth;
  const animateIntoSplit =
    animateVariantChange && transitionDirection > 0 && !isFullWidth;
  const animateIntoFull =
    animateVariantChange && transitionDirection < 0 && isFullWidth;

  const nextWrapperRef = useRef<HTMLDivElement>(null);
  const prevIsFullWidthRef = useRef<boolean>(isFullWidth);

  useLayoutEffect(() => {
    const el = nextWrapperRef.current;
    if (!el) return;

    const wasFullWidth = prevIsFullWidthRef.current;
    prevIsFullWidthRef.current = isFullWidth;

    if (wasFullWidth === isFullWidth) return;
    if (!animateVariantChange) return;

    // 1. Get the newly rendered target width (from the updated classes)
    el.style.transition = "none";
    el.style.width = ""; // ensure no inline style is overriding
    const targetWidth = el.getBoundingClientRect().width;

    // 2. Temporarily swap classes to measure the start width
    const currentClassName = el.className;
    if (wasFullWidth) {
      // It WAS full width, so simulate the full width state
      el.className = currentClassName.replace("w-auto", "w-full");
    } else {
      // It WAS split width, simulate split width state
      el.className = currentClassName.replace("w-full", "w-auto");
    }
    const startWidth = el.getBoundingClientRect().width;

    // 3. Restore the correct target classes
    el.className = currentClassName;

    if (Math.abs(targetWidth - startWidth) < 1) return;

    // 4. Set inline style to start width and force reflow
    el.style.width = `${startWidth}px`;
    void el.offsetWidth;

    // 5. Animate to target width
    el.style.transition = "width 300ms cubic-bezier(0.22, 1, 0.36, 1)";
    el.style.width = `${targetWidth}px`;

    const onEnd = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === "width") {
        el.style.width = "";
        el.style.transition = "";
        el.removeEventListener("transitionend", onEnd);
      }
    };
    el.addEventListener("transitionend", onEnd);

    return () => {
      el.removeEventListener("transitionend", onEnd);
    };
  }, [isFullWidth, animateVariantChange]);

  return (
    <>
      <div className="h-px bg-neutral-200 dark:bg-neutral-700/80 flex-shrink-0 mx-6" />
      <div className="flex-shrink-0 bg-[#F7F7F7] dark:bg-neutral-950">
        <div className="px-6 py-5">
          <div className="flex items-center justify-end relative w-full min-h-[40px]">
            {/* Back Button Container */}
            <div
              className={`absolute left-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                backShouldShow
                  ? "opacity-100 translate-x-0"
                  : "pointer-events-none opacity-0 -translate-x-4"
              }`}
              style={{
                animation: animateIntoSplit
                  ? "footerBackEnter 420ms 120ms cubic-bezier(0.16,1,0.3,1) both"
                  : undefined,
              }}
              aria-hidden={!backShouldShow}
            >
              {showBack && onBack ? (
                <Button
                  variant="secondary"
                  icon={ArrowLeft}
                  iconPosition="left"
                  onClick={onBack}
                  className="whitespace-nowrap"
                >
                  {backLabel}
                </Button>
              ) : null}
            </div>

            {/* Next Button Container */}
            <div
              ref={nextWrapperRef}
              className={`flex min-w-0 ${isFullWidth ? "w-full" : "w-auto"}`}
              style={{
                animation: animateIntoFull
                  ? "footerNextToFull 280ms cubic-bezier(0.22,1,0.36,1) both"
                  : undefined,
              }}
            >
              <Button
                variant="primary"
                fullWidth={true}
                icon={ArrowRight}
                onClick={onNext}
                disabled={nextDisabled}
                className="transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] w-full"
              >
                {nextLabel}
              </Button>
            </div>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes footerBackEnter {
          from {
            opacity: 0;
            transform: translateX(-36px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        @keyframes footerNextToFull {
          from {
            opacity: 0;
            transform: translateX(-10px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `}</style>
    </>
  );
}
