import type { Meta, StoryObj } from "@storybook/react";
import Badge from "./Badge";

const meta: Meta<typeof Badge> = {
  title: "Design System/Badge",
  component: Badge,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A small label for risk levels, statuses, or neutral tags. Variant determines the color scheme — risk badges map to severity colors, status badges to state colors.",
      },
    },
  },
  argTypes: {
    variant: {
      control: "select",
      options: ["risk", "status", "neutral"],
    },
    level: {
      control: "select",
      options: ["low", "medium", "high", "critical"],
      if: { arg: "variant", eq: "risk" },
    },
    status: {
      control: "select",
      options: ["active", "pending", "completed", "errored", "denied", "trusted", "untrusted"],
      if: { arg: "variant", eq: "status" },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const Neutral: Story = {
  args: {
    variant: "neutral",
    children: "Neutral",
  },
};

export const RiskLow: Story = {
  args: {
    variant: "risk",
    level: "low",
    children: "Low",
  },
};

export const RiskMedium: Story = {
  args: {
    variant: "risk",
    level: "medium",
    children: "Medium",
  },
};

export const RiskHigh: Story = {
  args: {
    variant: "risk",
    level: "high",
    children: "High",
  },
};

export const RiskCritical: Story = {
  args: {
    variant: "risk",
    level: "critical",
    children: "Critical",
  },
};

export const StatusActive: Story = {
  args: {
    variant: "status",
    status: "active",
    children: "Active",
  },
};

export const StatusPending: Story = {
  args: {
    variant: "status",
    status: "pending",
    children: "Pending",
  },
};

export const StatusCompleted: Story = {
  args: {
    variant: "status",
    status: "completed",
    children: "Completed",
  },
};

export const StatusErrored: Story = {
  args: {
    variant: "status",
    status: "errored",
    children: "Errored",
  },
};

export const AllVariants: Story = {
  render: () => (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">Risk</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="risk" level="low">Low</Badge>
          <Badge variant="risk" level="medium">Medium</Badge>
          <Badge variant="risk" level="high">High</Badge>
          <Badge variant="risk" level="critical">Critical</Badge>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">Status</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="status" status="active">Active</Badge>
          <Badge variant="status" status="pending">Pending</Badge>
          <Badge variant="status" status="completed">Completed</Badge>
          <Badge variant="status" status="errored">Errored</Badge>
          <Badge variant="status" status="denied">Denied</Badge>
          <Badge variant="status" status="trusted">Trusted</Badge>
          <Badge variant="status" status="untrusted">Untrusted</Badge>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">Neutral</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="neutral">Default</Badge>
        </div>
      </div>
    </div>
  ),
};
