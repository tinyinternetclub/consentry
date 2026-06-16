import type { Meta, StoryObj } from "@storybook/react";
import RiskBadge from "./RiskBadge";

const meta: Meta<typeof RiskBadge> = {
  title: "Design System/RiskBadge",
  component: RiskBadge,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component: "A color-coded pill displaying a risk level (low, medium, high, critical) with matching icon.",
      },
    },
  },
  argTypes: {
    risk: {
      control: "select",
      options: ["low", "medium", "high", "critical"],
    },
  },
};

export default meta;
type Story = StoryObj<typeof RiskBadge>;

export const Low: Story = {
  args: { risk: "low" },
};

export const Medium: Story = {
  args: { risk: "medium" },
};

export const High: Story = {
  args: { risk: "high" },
};

export const Critical: Story = {
  args: { risk: "critical" },
};
