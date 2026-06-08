import type { Meta, StoryObj } from "@storybook/react";
import { Check, Shield, ShieldAlert, ShieldOff } from "lucide-react";
import SectionHeader from "../../components/ui/SectionHeader";

type PresetKey = "strict" | "balanced" | "yolo";
type PolicyClassification = PresetKey | "custom";

type PresetCard = {
  key: PresetKey;
  label: string;
  description: string;
  icon: typeof Shield;
};

type PolicyScenario = {
  title: string;
  classification: PolicyClassification;
  basePreset: PresetKey | null;
  helperText: string;
  actionLabel?: string;
};

const PRESET_CARDS: PresetCard[] = [
  {
    key: "strict",
    label: "Strict",
    description:
      "Shell and network off. Every unrecognized call is blocked unless you approve it.",
    icon: ShieldAlert,
  },
  {
    key: "balanced",
    label: "Balanced",
    description:
      "Shell on with common destructive commands blocked. Unknown calls flagged for review.",
    icon: Shield,
  },
  {
    key: "yolo",
    label: "YOLO",
    description:
      "Minimal enforcement. Passes almost everything through. Best for local, trusted environments.",
    icon: ShieldOff,
  },
];

function PolicyPresetPreview({ scenario }: { scenario: PolicyScenario }) {
  const activePreset =
    scenario.classification === "custom"
      ? scenario.basePreset
      : scenario.classification;

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-[0_12px_30px_-24px_rgba(0,0,0,0.3)]">
      <div className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-neutral-500">
          {scenario.title}
        </p>
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-[12px] text-neutral-600">
          <div className="flex items-center justify-between gap-4">
            <span>classification</span>
            <code className="font-mono text-neutral-900">
              {scenario.classification}
            </code>
          </div>
          <div className="mt-2 flex items-center justify-between gap-4">
            <span>base_preset</span>
            <code className="font-mono text-neutral-900">
              {scenario.basePreset ?? "null"}
            </code>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3">
        {PRESET_CARDS.map(({ key, icon: Icon, label, description }) => {
          const active = activePreset === key;
          const modified =
            scenario.classification === "custom" && scenario.basePreset === key;

          return (
            <div
              key={key}
              className={`relative rounded-xl border p-4 transition-all duration-200 ${
                active
                  ? "border-neutral-400 shadow-sm"
                  : "border-neutral-200 bg-white"
              }`}
            >
              {active && !modified && (
                <span className="absolute right-3 top-3 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-900">
                  <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                </span>
              )}
              {modified && (
                <span className="absolute right-3 top-3 rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-neutral-700">
                  Modified
                </span>
              )}
              <Icon
                className={`mb-3 h-4 w-4 ${
                  active ? "text-neutral-800" : "text-neutral-500"
                }`}
                strokeWidth={1}
              />
              <p
                className={`mb-1.5 text-[13px] font-medium ${
                  active ? "text-neutral-900" : "text-neutral-600"
                }`}
              >
                {label}
              </p>
              <p className="text-[11px] leading-relaxed text-neutral-500">
                {description}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2 border-t border-neutral-200 pt-4 text-[12px] text-neutral-500">
        <p>{scenario.helperText}</p>
        {scenario.actionLabel && (
          <button className="w-fit text-neutral-800 transition-colors hover:text-neutral-950">
            {scenario.actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function PolicyPresetConceptPreview() {
  const scenarios: PolicyScenario[] = [
    {
      title: "Exact Preset Match",
      classification: "balanced",
      basePreset: "balanced",
      helperText: "This policy currently matches the Balanced preset.",
    },
    {
      title: "Custom From Balanced",
      classification: "custom",
      basePreset: "balanced",
      helperText:
        "This policy started from Balanced and now includes custom changes.",
      actionLabel: "Revert to Balanced",
    },
    {
      title: "Now Matches YOLO",
      classification: "yolo",
      basePreset: "balanced",
      helperText:
        "The current rules now exactly match YOLO. The starting point is still stored as Balanced.",
    },
  ];

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(245,245,245,0.8),_white_55%)] p-8 text-neutral-900">
      <div className="mx-auto max-w-7xl space-y-8">
        <SectionHeader
          title="Policy Preset Model"
          description="Temporary mock-up for separating current classification from historical base preset. Enforcement still comes from the full saved policy JSON."
          ruled={false}
        />

        <div className="grid gap-6 xl:grid-cols-3">
          {scenarios.map((scenario) => (
            <PolicyPresetPreview key={scenario.title} scenario={scenario} />
          ))}
        </div>
      </div>
    </div>
  );
}

const meta: Meta<typeof PolicyPresetConceptPreview> = {
  title: "Dashboard/Policy Preset Model",
  component: PolicyPresetConceptPreview,
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "Concept preview for how the Policy preset row can communicate the difference between the current classification and the original base preset stored with the policy.",
      },
    },
  },
};

export default meta;

type Story = StoryObj<typeof PolicyPresetConceptPreview>;

export const Overview: Story = {};
