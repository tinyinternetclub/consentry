import { ShieldAlert, ShieldCheck, ShieldOff } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import type { PolicyPreset } from "../../../types";
import StepContainer from "../../../components/ui/StepContainer";
import SelectableCard from "../../../components/ui/SelectableCard";
import { Typography } from "../../../components/ui/Typography";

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
      "Every file write, web request, shell command, and server action requires your approval before it runs. The right choice for new or untrusted agents.",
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
    icon: ShieldOff,
    description: "Minimal friction. Only blocks truly dangerous operations.",
    detail:
      "Only truly critical actions — modifying system settings, installing software, reaching unknown servers — require approval. Everything else goes through.",
  },
];

export default function PresetStep({ state, setState }: Props) {
  return (
    <StepContainer>
      <div
        className="onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "40ms" }}
      >
        <Typography variant="h2">Choose Policy Preset</Typography>
        <Typography variant="muted" className="mt-1">
          Pick a starting point. You can adjust individual rules from the
          dashboard at any time.
        </Typography>
      </div>

      <div
        className="grid gap-4 onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "120ms" }}
      >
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
