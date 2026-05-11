import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import StepFooter from "./StepFooter";

const meta: Meta<typeof StepFooter> = {
  title: "Design System/StepFooter",
  component: StepFooter,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "Navigation footer with Back and Next buttons for step-based flows.",
      },
    },
  },
  argTypes: {
    onBack: { action: "back" },
    onNext: { action: "next" },
    nextDisabled: { control: "boolean" },
  },
};

export default meta;
type Story = StoryObj<typeof StepFooter>;

export const Default: Story = {
  args: {
    onBack: fn(),
    onNext: fn(),
  },
};

export const NextDisabled: Story = {
  args: {
    onBack: fn(),
    onNext: fn(),
    nextDisabled: true,
  },
};
