import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { fn, userEvent, within, expect } from "storybook/test";
import Toggle from "./Toggle";

const meta: Meta<typeof Toggle> = {
  title: "Design System/Toggle",
  component: Toggle,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A switch control with optional label and description. Supports disabled state.",
      },
    },
  },
  argTypes: {
    onChange: { action: "toggled" },
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof Toggle>;

export const Enabled: Story = {
  args: {
    enabled: true,
    onChange: fn(),
    label: "Enable notifications",
    description: "Receive alerts when high-risk events occur.",
  },
};

export const Disabled: Story = {
  args: {
    enabled: false,
    onChange: fn(),
    label: "Enable notifications",
    description: "Receive alerts when high-risk events occur.",
  },
};

export const WithoutLabel: Story = {
  args: {
    enabled: true,
    onChange: fn(),
  },
};

export const DisabledState: Story = {
  args: {
    enabled: false,
    onChange: fn(),
    label: "Auto-approve trusted agents",
    description: "This setting is locked by your administrator.",
    disabled: true,
  },
};

export const Interactive: Story = {
  render: function Render() {
    const [enabled, setEnabled] = useState(false);
    return (
      <Toggle
        enabled={enabled}
        onChange={setEnabled}
        label="Enable notifications"
        description="Receive alerts when high-risk events occur."
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("switch");

    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  },
};
