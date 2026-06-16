import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { fn, userEvent, within, expect } from "storybook/test";
import Tabs from "./Tabs";

const meta: Meta<typeof Tabs> = {
  title: "Design System/Tabs",
  component: Tabs,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "Horizontal tab bar for step-based navigation. Tabs can be enabled or disabled via the isReachable callback, and the active tab shows an animated underline indicator. Use with a single step to display a standalone screen heading.",
      },
    },
  },
  argTypes: {
    onStepClick: { action: "stepClick" },
    isReachable: {
      description: "Callback that determines if a tab at index i is clickable",
      control: false,
    },
    currentStep: {
      description: "Zero-based index of the active tab",
      control: { type: "number", min: 0 },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Tabs>;

export const Default: Story = {
  args: {
    steps: ["Welcome", "Connect", "Preset", "Ready"],
    currentStep: 0,
    isReachable: () => true,
    onStepClick: fn(),
  },
};

export const Interactive: Story = {
  args: {
    steps: ["Welcome", "Connect", "Preset", "Ready"],
    onStepClick: fn(),
  },
  render: function Render(args) {
    const [currentStep, setCurrentStep] = useState(0);
    return (
      <Tabs
        steps={args.steps}
        currentStep={currentStep}
        isReachable={(i) => i <= currentStep + 1}
        onStepClick={(i) => {
          setCurrentStep(i);
          args.onStepClick?.(i);
        }}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const connectTab = canvas.getByRole("button", { name: "Connect" });
    await userEvent.click(connectTab);
    await expect(connectTab).not.toBeDisabled();

    const presetTab = canvas.getByRole("button", { name: "Preset" });
    await userEvent.click(presetTab);

    const readyTab = canvas.getByRole("button", { name: "Ready" });
    await userEvent.click(readyTab);
  },
};

export const OneStep: Story = {
  name: "One Step (screen heading)",
  args: {
    steps: ["Dashboard"],
    currentStep: 0,
    isReachable: () => true,
    onStepClick: fn(),
  },
};

export const TwoSteps: Story = {
  args: {
    steps: ["Setup", "Done"],
    currentStep: 0,
    isReachable: () => true,
    onStepClick: fn(),
  },
};

export const ManySteps: Story = {
  args: {
    steps: [
      "Welcome",
      "Account",
      "Connect",
      "Configure",
      "Policies",
      "Agents",
      "Review",
      "Deploy",
    ],
    currentStep: 3,
    isReachable: (i: number) => i <= 4,
    onStepClick: fn(),
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
};

export const AllDisabled: Story = {
  args: {
    steps: ["Welcome", "Connect", "Preset", "Ready"],
    currentStep: 0,
    isReachable: (i: number) => i === 0,
    onStepClick: fn(),
  },
};
