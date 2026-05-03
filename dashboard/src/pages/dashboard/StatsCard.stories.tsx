import type { Meta, StoryObj } from "@storybook/react";
import { Activity, ClipboardList, Server } from "lucide-react";
import StatsCard from "./StatsCard";
import ThreeColumnBar from "../../components/ui/ThreeColumnBar";

const meta: Meta<typeof StatsCard> = {
  title: "Dashboard/StatsCard",
  component: StatsCard,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "Displays a single metric with an icon, label, and large numeric value. " +
          "Use `valueColor='amber'` for values that require attention (e.g. pending items).",
      },
    },
  },
  argTypes: {
    valueColor: {
      control: "select",
      options: ["neutral", "amber"],
    },
    value: { control: "number" },
    label: { control: "text" },
  },
};

export default meta;
type Story = StoryObj<typeof StatsCard>;

export const Default: Story = {
  name: "Neutral",
  args: {
    icon: Activity,
    label: "Active Sessions",
    value: 1,
    valueColor: "neutral",
  },
};

export const Amber: Story = {
  name: "Amber (attention)",
  args: {
    icon: ClipboardList,
    label: "Pending Consents",
    value: 2,
    valueColor: "amber",
  },
};

export const ThreeColumn: Story = {
  name: "Three Column Bar",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <ThreeColumnBar
      columnPadding="py-0"
      columns={[
        {
          content: (
            <StatsCard icon={ClipboardList} label="Pending Consents" value={2} valueColor="amber" />
          ),
        },
        {
          content: <StatsCard icon={Activity} label="Active Sessions" value={1} />,
        },
        {
          content: <StatsCard icon={Server} label="Active Servers" value={3} />,
        },
      ]}
    />
  ),
};
