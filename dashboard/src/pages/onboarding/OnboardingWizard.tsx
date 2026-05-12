import { useState } from "react";
import { useNavigate } from "react-router-dom";
import WelcomeStep from "./steps/WelcomeStep";
import ImportConfigStep from "./steps/ImportConfigStep";
import PresetStep from "./steps/PresetStep";
import ReadyStep from "./steps/ReadyStep";
import Tabs from "../../components/ui/Tabs";
import StickyOnboardingFooter from "../../components/ui/StickyOnboardingFooter";
import type { PolicyPreset } from "../../types";
import AppHeader from "../../components/layout/AppHeader";
import PageShell from "../../components/layout/PageShell";

export interface OnboardingState {
  clients: ("claude-desktop" | "claude-code")[];
  preset: PolicyPreset;
}

const steps = ["Welcome", "Connect", "Preset", "Ready"];

export default function OnboardingWizard() {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(0);
  const [prevStep, setPrevStep] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [state, setState] = useState<OnboardingState>({
    clients: ["claude-desktop"],
    preset: "balanced",
  });

  const canAdvance = () => {
    if (currentStep === 0) return true;
    if (currentStep === 1) return state.clients.length > 0;
    return true;
  };

  const changeStep = (next: number) => {
    if (next === currentStep || animating) return;
    setPrevStep(currentStep);
    setCurrentStep(next);
    setAnimating(true);
    setTimeout(() => setAnimating(false), 220);
  };

  const goNext = () => {
    if (canAdvance()) changeStep(Math.min(steps.length - 1, currentStep + 1));
  };

  const goBack = () => {
    changeStep(Math.max(0, currentStep - 1));
  };

  const handleComplete = () => {
    localStorage.setItem("consentry_onboarded", "true");
    navigate("/dashboard");
  };

  const getFooterVariant = () => {
    if (currentStep === 0 || currentStep === steps.length - 1) {
      return "full-width";
    }
    return "split";
  };

  const getNextLabel = () => {
    if (currentStep === steps.length - 1) {
      return "Open dashboard";
    }
    return "Next";
  };

  const isReachable = (i: number) =>
    i <= currentStep || (i === currentStep + 1 && canAdvance());

  const [, setSettingsOpen] = useState(false);

  const direction = currentStep > prevStep ? 1 : -1;

  const tabBar = (
    <Tabs
      steps={steps}
      currentStep={currentStep}
      isReachable={isReachable}
      onStepClick={(i) => {
        if (isReachable(i)) changeStep(i);
      }}
    />
  );

  const handleNext = () => {
    if (currentStep === steps.length - 1) {
      handleComplete();
    } else {
      goNext();
    }
  };

  const footer = (
    <StickyOnboardingFooter
      variant={getFooterVariant()}
      onBack={currentStep > 0 ? goBack : undefined}
      onNext={handleNext}
      nextDisabled={!canAdvance()}
      nextLabel={getNextLabel()}
      showBack={currentStep > 0}
    />
  );

  return (
    <>
      <AppHeader
        mode={"onboarding"}
        onSettingsOpen={() => setSettingsOpen(true)}
        onSettingsClose={() => setSettingsOpen(false)}
      />
      <PageShell tabBar={tabBar} footer={footer}>
        <div
          key={currentStep}
          style={{
            animation: animating
              ? `slideIn${direction > 0 ? "Right" : "Left"} 200ms ease-out`
              : undefined,
          }}
        >
          {currentStep === 0 && <WelcomeStep />}
          {currentStep === 1 && (
            <ImportConfigStep state={state} setState={setState} />
          )}
          {currentStep === 2 && (
            <PresetStep state={state} setState={setState} />
          )}
          {currentStep === 3 && (
            <ReadyStep state={state} />
          )}
        </div>
        <style>{`
          @keyframes slideInRight {
            from { opacity: 0; transform: translateX(24px); }
            to   { opacity: 1; transform: translateX(0); }
          }
          @keyframes slideInLeft {
            from { opacity: 0; transform: translateX(-24px); }
            to   { opacity: 1; transform: translateX(0); }
          }
        `}</style>
      </PageShell>
    </>
  );
}
