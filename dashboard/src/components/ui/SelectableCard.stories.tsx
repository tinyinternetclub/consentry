import type { Meta, StoryObj } from "@storybook/react";
import { Shield, Terminal, Monitor, ShieldCheck } from "lucide-react";
import SelectableCard from "./SelectableCard";

const meta: Meta<typeof SelectableCard> = {
  title: "Design System/SelectableCard",
  component: SelectableCard,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SelectableCard>;

export const CheckboxUnselected: Story = {
  args: {
    type: "checkbox",
    selected: false,
    onToggle: () => {},
    icon: Monitor,
    title: "Claude Desktop",
    description:
      "Consentry will auto-detect your config and wrap your MCP servers automatically.",
  },
};

export const CheckboxSelected: Story = {
  args: {
    type: "checkbox",
    selected: true,
    onToggle: () => {},
    icon: Terminal,
    title: "Claude Code",
    description:
      "Add the Consentry hook to your Claude Code settings to monitor remote connectors.",
  },
};

export const CheckboxWithChildren: Story = {
  args: {
    type: "checkbox",
    selected: true,
    onToggle: () => {},
    icon: Terminal,
    title: "Claude Code",
    description: "Expanded content appears below when selected.",
  },
  render: (args) => (
    <SelectableCard {...args}>
      <div className="rounded-lg bg-neutral-900 text-neutral-300 p-3 text-xs font-mono">
        {"{\n  \"hooks\": { ... }\n}"}
      </div>
    </SelectableCard>
  ),
};

export const RadioUnselected: Story = {
  args: {
    type: "radio",
    selected: false,
    onToggle: () => {},
    icon: Shield,
    title: "Strict",
    description: "Maximum safety. All actions require explicit consent.",
    detail:
      "Every file write, web request, shell command, and server action will be blocked until you approve.",
  },
};

export const RadioSelected: Story = {
  args: {
    type: "radio",
    selected: true,
    onToggle: () => {},
    icon: ShieldCheck,
    title: "Balanced",
    description: "Smart defaults. Blocks risky actions, allows safer ones.",
    detail:
      "Writes, requests to unknown sites, and risky actions require your approval.",
    badge: "Recommended",
  },
};

export const Disabled: Story = {
  args: {
    type: "checkbox",
    selected: false,
    onToggle: () => {},
    icon: Monitor,
    title: "Claude Desktop",
    description: "This option is currently unavailable.",
    disabled: true,
  },
};
