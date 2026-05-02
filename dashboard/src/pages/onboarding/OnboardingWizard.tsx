import { useState } from "react";
import { useNavigate } from "react-router-dom";
import ThemeToggle from "../../components/ui/ThemeToggle";
import { Typography } from "../../components/ui/Typography";
import WelcomeStep from "./steps/WelcomeStep";
import ImportConfigStep from "./steps/ImportConfigStep";
import PresetStep from "./steps/PresetStep";
import ReadyStep from "./steps/ReadyStep";
import StepTabs from "../../components/ui/StepTabs";
import StepFooter from "../../components/ui/StepFooter";
import type { PolicyPreset } from "../../types";
import { DotBackground } from "../../components/ui/DotBackground";

export interface OnboardingState {
  clients: ("claude-desktop" | "claude-code")[];
  agents: { key: string; name: string; role: string; model: string }[];
  preset: PolicyPreset;
}

const steps = ["Welcome", "Connect", "Preset", "Ready"];

export default function OnboardingWizard() {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(0);
  const [state, setState] = useState<OnboardingState>({
    clients: ["claude-desktop"],
    agents: [],
    preset: "balanced",
  });

  const canAdvance = () => {
    if (currentStep === 0) return true;
    if (currentStep === 1) return state.clients.length > 0;
    return true;
  };

  const goNext = () => {
    if (canAdvance()) {
      setCurrentStep((s) => Math.min(steps.length - 1, s + 1));
    }
  };

  const goBack = () => {
    setCurrentStep((s) => Math.max(0, s - 1));
  };

  const handleComplete = () => {
    localStorage.setItem("consentry_onboarded", "true");
    navigate("/dashboard");
  };

  const showFooterNav = currentStep > 0 && currentStep < steps.length - 1;

  const isReachable = (i: number) =>
    i <= currentStep || (i === currentStep + 1 && canAdvance());

  return (
    <DotBackground>
      <div className="min-h-screen flex flex-col transition-colors duration-200 mx-auto">
        <header className="h-14 flex items-center flex-shrink-0">
          <div className="w-full mx-auto px-6 flex items-center justify-between">
            <span className="font-medium text-[18px] text-neutral-900 dark:text-neutral-100 tracking-tight">
              Consentry
            </span>
            <ThemeToggle />
          </div>
        </header>

        <div className="min-h-screen flex flex-col transition-colors duration-200 mx-auto w-full max-w-[624px]">
          <div className="mt-10 md:mt-10 w-full mx-auto max-w-[624px] px-6">
            <Typography variant="h1">Onboarding</Typography>
            <div className="h-px bg-neutral-200 dark:bg-neutral-800 mt-4" />
          </div>

          <div className=" px-6">
            <StepTabs
              steps={steps}
              currentStep={currentStep}
              isReachable={isReachable}
              onStepClick={(i) => {
                if (isReachable(i)) setCurrentStep(i);
              }}
            />
          </div>

          <div className="flex-1 w-full mx-auto max-w-[624px] px-6">
            {currentStep === 0 && <WelcomeStep onNext={goNext} />}
            {currentStep === 1 && (
              <ImportConfigStep state={state} setState={setState} />
            )}
            {currentStep === 2 && (
              <PresetStep state={state} setState={setState} />
            )}
            {currentStep === 3 && (
              <ReadyStep state={state} onComplete={handleComplete} />
            )}

            {showFooterNav && (
              <StepFooter
                onBack={goBack}
                onNext={goNext}
                nextDisabled={!canAdvance()}
              />
            )}
          </div>
        </div>
      </div>
    </DotBackground>
  );
}
