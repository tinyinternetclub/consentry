import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import DropdownMenu from "./DropdownMenu";

const TIME_OPTIONS = [
  { label: "Last 24 hours", value: "24h" },
  { label: "Last 7 days", value: "7d" },
  { label: "Last 30 days", value: "30d" },
  { label: "All time", value: "all" },
];

const RISK_OPTIONS = [
  { label: "All risk levels", value: "all" },
  { label: "High", value: "high" },
  { label: "Medium", value: "medium" },
  { label: "Low", value: "low" },
];

const meta: Meta<typeof DropdownMenu> = {
  title: "UI/DropdownMenu",
  component: DropdownMenu,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A floating dropdown built with @floating-ui/react. Renders a trigger button and a portal-mounted menu. " +
          "Pass `triggerClassName` to customize the trigger appearance.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof DropdownMenu>;

function TimeRangePickerStory() {
  const [value, setValue] = useState<string | null>("7d");
  return <DropdownMenu value={value} options={TIME_OPTIONS} onChange={setValue} />;
}

function RiskFilterStory() {
  const [value, setValue] = useState<string | null>("all");
  return <DropdownMenu value={value} options={RISK_OPTIONS} onChange={setValue} />;
}

function ManyOptionsStory() {
  const options = Array.from({ length: 12 }, (_, i) => ({
    label: `Option ${i + 1}`,
    value: `opt_${i + 1}`,
  }));
  const [value, setValue] = useState<string | null>("opt_1");
  return <DropdownMenu value={value} options={options} onChange={setValue} />;
}

export const Default: Story = {
  name: "Time range picker",
  render: () => <TimeRangePickerStory />,
};

export const RiskFilter: Story = {
  name: "Risk filter",
  render: () => <RiskFilterStory />,
};

export const ManyOptions: Story = {
  name: "Many options",
  render: () => <ManyOptionsStory />,
};
