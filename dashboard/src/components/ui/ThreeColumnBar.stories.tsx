import type { Meta, StoryObj } from "@storybook/react";
import { Shield, MessageSquare, LayoutDashboard } from "lucide-react";
import ThreeColumnBar from "./ThreeColumnBar";
import { Typography } from "./Typography";

const meta: Meta<typeof ThreeColumnBar> = {
  title: "Design System/ThreeColumnBar",
  component: ThreeColumnBar,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "A three-column layout bar used on the onboarding welcome screen to highlight key features.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ThreeColumnBar>;

function FeatureColumn(Icon: React.ElementType, heading: string, lead: string) {
  return (
    <>
      <Icon className="w-[24px] h-[24px] text-neutral-500 dark:text-neutral-200" strokeWidth={1} />
      <Typography variant="h3" className="py-4 leading-5">{heading}</Typography>
      <Typography variant="body" size="sm" className="leading-[1.55]">{lead}</Typography>
    </>
  );
}

export const Default: Story = {
  args: {
    columns: [
      { content: FeatureColumn(Shield, "Policy Enforcement", "Set fine-grained rules for what each agent is allowed to do. Policies enforce automatically — no agent participation required.") },
      { content: FeatureColumn(MessageSquare, "Conversational Consent", "When an action falls outside policy, the agent pauses and asks you before proceeding. You decide, not the model.") },
      { content: FeatureColumn(LayoutDashboard, "Visual Dashboard", "Review every tool call, see what was allowed or blocked, and adjust your policy settings from a single screen.") },
    ],
  },
};
