import type { Meta, StoryObj } from "@storybook/react";
import StepFooter from "./StepFooter";

const meta: Meta<typeof StepFooter> = {
  title: "Design System/StepFooter",
  component: StepFooter,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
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
    onBack: () => {},
    onNext: () => {},
  },
};

export const NextDisabled: Story = {
  args: {
    onBack: () => {},
    onNext: () => {},
    nextDisabled: true,
  },
};
