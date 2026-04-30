import { ArrowLeft, ArrowRight } from "lucide-react";
import Button from "./Button";

interface StepFooterProps {
  onBack: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
}

export default function StepFooter({
  onBack,
  onNext,
  nextDisabled,
}: StepFooterProps) {
  return (
    <footer className="w-full pb-8 flex-shrink-0">
      <div className="flex items-center justify-between b pt-4 mt-6">
        <Button
          variant="secondary"
          icon={ArrowLeft}
          iconPosition="left"
          onClick={onBack}
        >
          Previous
        </Button>
        <Button
          variant="primary"
          icon={ArrowRight}
          onClick={onNext}
          disabled={nextDisabled}
        >
          Next
        </Button>
      </div>
    </footer>
  );
}