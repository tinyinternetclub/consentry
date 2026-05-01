import type { Meta, StoryObj } from "@storybook/react";
import FilterDropdown from "./FilterDropdown";

const meta: Meta<typeof FilterDropdown> = {
  title: "Design System/FilterDropdown",
  component: FilterDropdown,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component: "A compact dropdown filter used in table toolbars to narrow results by category.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof FilterDropdown>;

export const Default: Story = {
  args: {
    label: "Risk",
    options: ["Low", "Medium", "High", "Critical"],
  },
};

export const WithAgents: Story = {
  args: {
    label: "Agent",
    options: ["claude-desktop", "claude-code", "claude-mcp"],
  },
};
