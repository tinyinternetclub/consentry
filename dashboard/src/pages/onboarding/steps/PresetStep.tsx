import { ShieldAlert, ShieldCheck, Zap } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import type { PolicyPreset } from "../../../types";
import StepContainer from "../../../components/ui/StepContainer";
import SelectableCard from "../../../components/ui/SelectableCard";

interface Props {
  state: OnboardingState;
  setState: React.Dispatch<React.SetStateAction<OnboardingState>>;
}

const presets: {
  id: PolicyPreset;
  label: string;
  icon: typeof ShieldAlert;
  description: string;
  detail: string;
}[] = [
  {
    id: "strict",
    label: "Strict",
    icon: ShieldAlert,
    description: "Maximum safety. All actions require explicit consent.",
    detail:
      "Every file write, web request, shell command, and server action will be blocked until you approve. Best for untrusted or new agents.",
  },
  {
    id: "balanced",
    label: "Balanced",
    icon: ShieldCheck,
    description: "Smart defaults. Blocks risky actions, allows safer ones.",
    detail:
      "Writes, requests to unknown sites, and risky actions require your approval. Recommended for most users.",
  },
  {
    id: "yolo",
    label: "YOLO",
    icon: Zap,
    description: "Minimal friction. Only blocks truly dangerous operations.",
    detail:
      "Only critical actions like modifying system settings, installing software, or unknown servers get blocked.",
  },
];

export default function PresetStep({ state, setState }: Props) {
  return (
    <StepContainer>
      <div>
        <h2 className="text-[15px] sm:text-lg font-normal text-neutral-900 dark:text-neutral-100 break-all">
          Choose Policy Preset
        </h2>
        <p className="text-[13px] min-[400px]:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
          Select a baseline for how Consentry enforces policies. You can
          fine-tune individual scopes later.
        </p>
      </div>

      <div className="grid gap-4">
        {presets.map((p) => (
          <SelectableCard
            key={p.id}
            type="radio"
            selected={state.preset === p.id}
            onToggle={() => setState((prev) => ({ ...prev, preset: p.id }))}
            icon={p.icon}
            iconStrokeWidth={1}
            title={p.label}
            badge={p.id === "balanced" ? "Recommended" : undefined}
            description={p.description}
            detail={p.detail}
          />
        ))}
      </div>
    </StepContainer>
  );
}
