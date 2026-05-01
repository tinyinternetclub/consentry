import type { Meta, StoryObj } from "@storybook/react";
import StepContainer from "./StepContainer";

const meta: Meta<typeof StepContainer> = {
  title: "Design System/StepContainer",
  component: StepContainer,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "A wrapper providing consistent padding and spacing for onboarding step content.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof StepContainer>;

export const Default: Story = {
  args: {
    children: (
      <div>
        <h2 className="text-lg font-normal text-neutral-900 dark:text-neutral-100">
          Step Content
        </h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-2">
          StepContainer provides consistent padding, spacing, and font weight
          for onboarding step content.
        </p>
      </div>
    ),
  },
};