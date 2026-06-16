import type { Meta, StoryObj } from "@storybook/react";
import SectionHeader from "./SectionHeader";

const meta: Meta<typeof SectionHeader> = {
  title: "Design System/SectionHeader",
  component: SectionHeader,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: "Page-level heading with title and description text, used at the top of dashboard sections.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof SectionHeader>;

export const Default: Story = {
  args: {
    title: "Events",
    description: "Monitor and review all MCP tool calls made by your agents. Use filters to narrow down specific actions, risk levels, or time ranges.",
  },
};

export const Short: Story = {
  args: {
    title: "Settings",
    description: "Configure your Consentry instance preferences and default policies.",
  },
};
