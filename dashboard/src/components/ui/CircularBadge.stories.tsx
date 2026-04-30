import type { Meta, StoryObj } from "@storybook/react";
import { CircularBadge } from "./CircularBadge";

const meta: Meta<typeof CircularBadge> = {
  title: "Design System/CircularBadge",
  component: CircularBadge,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<typeof CircularBadge>;

export const Default: Story = {};