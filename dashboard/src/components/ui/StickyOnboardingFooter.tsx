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
}

export default function StickyOnboardingFooter({
  variant,
  onBack,
  onNext,
  nextDisabled = false,
  backLabel = "Previous",
  nextLabel = "Next",
  showBack = true,
}: StickyOnboardingFooterProps) {
  return (
    <>
      <div className="h-px bg-neutral-200 dark:bg-neutral-700/80 flex-shrink-0" />
      <div className="flex-shrink-0 bg-[#FCFCFC] dark:bg-neutral-950">
        {variant === "full-width" ? (
          <div className="px-6 py-5">
            <Button
              variant="primary"
              fullWidth
              icon={ArrowRight}
              onClick={onNext}
              disabled={nextDisabled}
            >
              {nextLabel}
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between px-6 py-5">
            {showBack && onBack ? (
              <Button
                variant="secondary"
                icon={ArrowLeft}
                iconPosition="left"
                onClick={onBack}
              >
                {backLabel}
              </Button>
            ) : (
              <div />
            )}
            <Button
              variant="primary"
              icon={ArrowRight}
              onClick={onNext}
              disabled={nextDisabled}
            >
              {nextLabel}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
