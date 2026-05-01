import type { Meta, StoryObj } from "@storybook/react";
import StatusDot from "./StatusDot";

const meta: Meta<typeof StatusDot> = {
  title: "Design System/StatusDot",
  component: StatusDot,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component: "A small colored circle indicating status (active, pending, denied, etc.) with optional pulse animation.",
      },
    },
  },
  argTypes: {
    status: {
      control: "select",
      options: ["active", "pending", "completed", "errored", "denied", "allow_once", "allow_session"],
    },
    pulse: { control: "boolean" },
  },
};

export default meta;
type Story = StoryObj<typeof StatusDot>;

export const Active: Story = {
  args: { status: "active" },
};

export const Pending: Story = {
  args: { status: "pending" },
};

export const Completed: Story = {
  args: { status: "completed" },
};

export const Errored: Story = {
  args: { status: "errored" },
};

export const Denied: Story = {
  args: { status: "denied" },
};

export const WithPulse: Story = {
  args: { status: "pending", pulse: true },
};

export const WithLabel: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <StatusDot {...args} />
      <span className="text-sm text-neutral-600 capitalize">{args.status}</span>
    </div>
  ),
  args: { status: "active" },
};
