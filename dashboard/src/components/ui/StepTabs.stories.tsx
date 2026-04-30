import type { Meta, StoryObj } from "@storybook/react";
import StepTabs from "./StepTabs";

const STEPS = ["Welcome", "Connect", "Preset", "Ready"];

const meta: Meta<typeof StepTabs> = {
  title: "Design System/StepTabs",
  component: StepTabs,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  argTypes: {
    onStepClick: { action: "stepClick" },
  },
};

export default meta;
type Story = StoryObj<typeof StepTabs>;

export const FirstStep: Story = {
  args: {
    steps: STEPS,
    currentStep: 0,
    isReachable: (i) => i <= 0 || i === 1,
    onStepClick: () => {},
  },
};

export const MiddleStep: Story = {
  args: {
    steps: STEPS,
    currentStep: 1,
    isReachable: (i) => i <= 1 || i === 2,
    onStepClick: () => {},
  },
};

export const LastStep: Story = {
  args: {
    steps: STEPS,
    currentStep: 3,
    isReachable: () => true,
    onStepClick: () => {},
  },
};
