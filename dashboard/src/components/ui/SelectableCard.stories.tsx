import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { fn, userEvent, within, expect } from "storybook/test";
import { Shield, Terminal, Monitor, ShieldCheck } from "lucide-react";
import SelectableCard from "./SelectableCard";

const meta: Meta<typeof SelectableCard> = {
  title: "Design System/SelectableCard",
  component: SelectableCard,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A card that acts as a checkbox or radio input. Clicking anywhere on the card toggles selection. Supports icons, badges, detail text, and expandable children.",
      },
    },
  },
  argTypes: {
    onToggle: { action: "toggled" },
    icon: { control: false },
  },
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
    onToggle: fn(),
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
    onToggle: fn(),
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
    onToggle: fn(),
    icon: Terminal,
    title: "Claude Code",
    description: "Expanded content appears below when selected.",
  },
  render: (args) => (
    <SelectableCard {...args}>
      <div className="rounded-lg bg-neutral-900 text-neutral-300 p-3 text-xs font-mono">
        {'{\n  "hooks": { ... }\n}'}
      </div>
    </SelectableCard>
  ),
};

export const RadioUnselected: Story = {
  args: {
    type: "radio",
    selected: false,
    onToggle: fn(),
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
    onToggle: fn(),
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
    onToggle: fn(),
    icon: Monitor,
    title: "Claude Desktop",
    description: "This option is currently unavailable.",
    disabled: true,
  },
};

export const InteractiveCheckbox: Story = {
  render: function Render() {
    const [selected, setSelected] = useState(false);
    return (
      <SelectableCard
        type="checkbox"
        selected={selected}
        onToggle={() => setSelected(!selected)}
        icon={Terminal}
        title="Claude Code"
        description="Click anywhere on the card to toggle."
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByText("Claude Code").closest("div[class*='border']")!;
    await userEvent.click(card);
    await expect(canvas.getByRole("checkbox")).toBeChecked();
    await userEvent.click(card);
    await expect(canvas.getByRole("checkbox")).not.toBeChecked();
  },
};

export const InteractiveRadioGroup: Story = {
  render: function Render() {
    const [selected, setSelected] = useState<string>("balanced");
    const options = [
      {
        key: "strict",
        icon: Shield,
        title: "Strict",
        description: "Maximum safety.",
      },
      {
        key: "balanced",
        icon: ShieldCheck,
        title: "Balanced",
        description: "Smart defaults.",
        badge: "Recommended",
      },
    ];
    return (
      <div className="space-y-3">
        {options.map((opt) => (
          <SelectableCard
            key={opt.key}
            type="radio"
            selected={selected === opt.key}
            onToggle={() => setSelected(opt.key)}
            icon={opt.icon}
            title={opt.title}
            description={opt.description}
            badge={opt.badge}
          />
        ))}
      </div>
    );
  },
};
