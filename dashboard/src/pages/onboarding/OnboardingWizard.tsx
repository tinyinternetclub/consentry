import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import {
  DASHBOARD_HANDOFF_EVENT,
  DASHBOARD_HANDOFF_FLAG,
  DASHBOARD_HANDOFF_TAB_KEY,
} from "../../App";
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
  clients: ("claude-desktop" | "claude-code" | "picoclaw" | "zeroclaw")[];
  preset: PolicyPreset;
}

const steps = ["Welcome", "Connect", "Preset", "Ready"];
const getFooterVariantForStep = (step: number) =>
  step === 0 || step === steps.length - 1 ? "full-width" : "split";
const CONTENT_ANIMATION_MS = 220;
const FOOTER_VARIANT_ANIMATION_MS = 700;
const DASHBOARD_HANDOFF_MS = 1560;
const ONBOARDED_STORAGE_KEY = "consentry_onboarded";

export default function OnboardingWizard() {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(0);
  const [prevStep, setPrevStep] = useState(0);
  const [contentAnimating, setContentAnimating] = useState(false);
  const [footerAnimating, setFooterAnimating] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [state, setState] = useState<OnboardingState>({
    clients: ["claude-desktop", "claude-code"],
    preset: "balanced",
  });

  const canAdvance = () => {
    if (currentStep === 0) return true;
    if (currentStep === 1) return state.clients.length > 0;
    return true;
  };

  const changeStep = (next: number) => {
    if (next === currentStep || contentAnimating || footerAnimating) return;
    setPrevStep(currentStep);
    setCurrentStep(next);
    setContentAnimating(true);
    setFooterAnimating(true);
    setTimeout(() => setContentAnimating(false), CONTENT_ANIMATION_MS);
    setTimeout(() => setFooterAnimating(false), FOOTER_VARIANT_ANIMATION_MS);
  };

  const goNext = () => {
    if (canAdvance()) changeStep(Math.min(steps.length - 1, currentStep + 1));
  };

  const goBack = () => {
    changeStep(Math.max(0, currentStep - 1));
  };

  const handleComplete = async () => {
    if (completing) return;
    setCompleting(true);
    localStorage.setItem(ONBOARDED_STORAGE_KEY, "true");
    sessionStorage.setItem(DASHBOARD_HANDOFF_FLAG, "true");
    sessionStorage.setItem(DASHBOARD_HANDOFF_TAB_KEY, "2");
    window.dispatchEvent(new Event(DASHBOARD_HANDOFF_EVENT));
    try {
      await api.put("/config", {
        onboarding: {
          completed: true,
          completedAt: new Date().toISOString(),
        },
      });
    } catch {
      // Keep the local fallback so the user can still get into the dashboard
      // if the backend update fails transiently.
    }
    window.setTimeout(() => {
      navigate("/dashboard");
    }, DASHBOARD_HANDOFF_MS);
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
  const footerVariant = getFooterVariantForStep(currentStep);
  const previousFooterVariant = getFooterVariantForStep(prevStep);
  const footerVariantChanged = footerVariant !== previousFooterVariant;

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
      variant={footerVariant}
      onBack={currentStep > 0 ? goBack : undefined}
      onNext={handleNext}
      nextDisabled={!canAdvance()}
      nextLabel={getNextLabel()}
      showBack={currentStep > 0}
      transitionDirection={direction}
      animateVariantChange={footerAnimating && footerVariantChanged}
    />
  );

  return (
    <div className={completing ? "onboarding-handoff-out" : undefined}>
      <AppHeader
        mode={"onboarding"}
        onSettingsOpen={() => setSettingsOpen(true)}
        onSettingsClose={() => setSettingsOpen(false)}
      />
      <PageShell tabBar={tabBar} footer={footer}>
        <div
          key={currentStep}
          style={{
            animation: contentAnimating
              ? `slideIn${direction > 0 ? "Right" : "Left"} 200ms ease-out`
              : undefined,
          }}
        >
          {currentStep === 0 && <WelcomeStep />}
          {currentStep === 1 && (
            <ImportConfigStep state={state} />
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
          @keyframes onboardingHandoffOut {
            0% {
              opacity: 1;
              filter: blur(0px);
              transform: scale(1);
            }
            100% {
              opacity: 0.18;
              filter: blur(22px);
              transform: scale(0.985);
            }
          }
          .onboarding-handoff-out {
            animation: onboardingHandoffOut ${DASHBOARD_HANDOFF_MS}ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
            transform-origin: center top;
            pointer-events: none;
            will-change: opacity, filter, transform;
          }
        `}</style>
      </PageShell>
    </div>
  );
}
