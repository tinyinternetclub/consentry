import type { Meta, StoryObj } from "@storybook/react";
import ThemeToggle from "./ThemeToggle";

const meta: Meta<typeof ThemeToggle> = {
  title: "Design System/ThemeToggle",
  component: ThemeToggle,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component: "A light/dark mode toggle button with two visual variants — one for onboarding, one for the sidebar.",
      },
    },
  },
  argTypes: {
    variant: {
      control: "select",
      options: ["onboarding", "sidebar"],
    },
  },
};

export default meta;
type Story = StoryObj<typeof ThemeToggle>;

export const Onboarding: Story = {
  args: {
    variant: "onboarding",
  },
};

export const Sidebar: Story = {
  args: {
    variant: "sidebar",
  },
};