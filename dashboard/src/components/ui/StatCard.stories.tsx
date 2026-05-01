import type { Meta, StoryObj } from "@storybook/react";
import { Shield, AlertTriangle, CheckCircle, Activity } from "lucide-react";
import StatCard from "./StatCard";

const meta: Meta<typeof StatCard> = {
  title: "Design System/StatCard",
  component: StatCard,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component: "A compact metric card showing an icon, label, and numeric count. Used in dashboard summary rows.",
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-64">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof StatCard>;

export const Default: Story = {
  args: {
    icon: <Shield className="w-5 h-5 text-emerald-600" strokeWidth={1.5} />,
    label: "Policies Active",
    count: 12,
  },
};

export const WithCustomColor: Story = {
  args: {
    icon: <AlertTriangle className="w-5 h-5 text-amber-600" strokeWidth={1.5} />,
    label: "High Risk Events",
    count: 3,
    countClassName: "text-amber-600 dark:text-amber-400",
  },
};

export const Safe: Story = {
  args: {
    icon: <CheckCircle className="w-5 h-5 text-emerald-600" strokeWidth={1.5} />,
    label: "Approved Requests",
    count: 1024,
    countClassName: "text-emerald-600 dark:text-emerald-400",
  },
};

export const WithActivity: Story = {
  args: {
    icon: <Activity className="w-5 h-5 text-blue-600" strokeWidth={1.5} />,
    label: "Requests Today",
    count: 47,
    countClassName: "text-blue-600 dark:text-blue-400",
  },
};
