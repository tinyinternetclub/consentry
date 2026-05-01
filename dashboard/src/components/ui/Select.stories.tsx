import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import Select from "./Select";

const sampleOptions = [
  { value: "allow", label: "Allow" },
  { value: "deny", label: "Deny" },
  { value: "prompt", label: "Prompt User" },
];

const meta: Meta<typeof Select> = {
  title: "Design System/Select",
  component: Select,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A styled native select dropdown with a custom chevron icon. Accepts an array of value/label options.",
      },
    },
  },
  argTypes: {
    onChange: { action: "changed" },
  },
};

export default meta;
type Story = StoryObj<typeof Select>;

export const Default: Story = {
  args: {
    options: sampleOptions,
    value: "",
    onChange: fn(),
    placeholder: "Select an action...",
  },
};

export const WithValue: Story = {
  args: {
    options: sampleOptions,
    value: "allow",
    onChange: fn(),
    placeholder: "Select...",
  },
};

export const Interactive: Story = {
  render: function Render() {
    const [value, setValue] = useState("");
    return (
      <Select
        options={sampleOptions}
        value={value}
        onChange={setValue}
        placeholder="Select an action..."
      />
    );
  },
};

export const ManyOptions: Story = {
  args: {
    options: [
      { value: "allow", label: "Allow" },
      { value: "deny", label: "Deny" },
      { value: "prompt", label: "Prompt User" },
      { value: "log", label: "Log Only" },
      { value: "rate_limit", label: "Rate Limit" },
      { value: "budget", label: "Apply Budget" },
      { value: "webhook", label: "Send Webhook" },
      { value: "dry_run", label: "Dry Run" },
      { value: "escalate", label: "Escalate" },
      { value: "quarantine", label: "Quarantine" },
      { value: "notify_admin", label: "Notify Admin" },
      { value: "require_mfa", label: "Require MFA" },
      { value: "shadow", label: "Shadow Mode" },
      { value: "block_session", label: "Block Session" },
      { value: "archive", label: "Archive" },
    ],
    value: "",
    onChange: fn(),
    placeholder: "Choose a policy action...",
  },
};

export const LongLabels: Story = {
  args: {
    options: [
      {
        value: "1",
        label: "Allow all read operations from trusted agents only",
      },
      {
        value: "2",
        label:
          "Deny write operations to sensitive directories with logging enabled",
      },
      {
        value: "3",
        label: "Prompt user for approval on every external network request",
      },
    ],
    value: "",
    onChange: fn(),
    placeholder: "Select a policy rule...",
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
};
