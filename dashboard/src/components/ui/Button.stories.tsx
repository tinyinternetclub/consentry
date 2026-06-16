import { ArrowLeft, ArrowRight, Settings } from "lucide-react";
import type { Meta, StoryObj } from "@storybook/react";
import Button from "./Button";

const meta: Meta<typeof Button> = {
  title: "Design System/Button",
  component: Button,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "Primary action button with variant styles, optional icon, and full-width mode.",
      },
    },
  },
  argTypes: {
    variant: {
      control: "select",
      options: ["primary", "secondary", "outline", "danger", "ghost"],
    },
    size: {
      control: "select",
      options: ["default"],
    },
    fullWidth: { control: "boolean" },
    iconPosition: {
      control: "select",
      options: ["left", "right"],
    },
    disabled: { control: "boolean" },
    icon: { control: false },
    onClick: { action: "clicked" },
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = {
  args: {
    variant: "primary",
    children: "Button",
  },
};

export const Secondary: Story = {
  args: {
    variant: "secondary",
    children: "Button",
  },
};

export const Outline: Story = {
  args: {
    variant: "outline",
    children: "Button",
  },
};

export const WithIconRight: Story = {
  args: {
    variant: "primary",
    icon: ArrowRight,
    iconPosition: "right",
    children: "Next",
  },
};

export const WithIconLeft: Story = {
  args: {
    variant: "secondary",
    icon: ArrowLeft,
    iconPosition: "left",
    children: "Previous",
  },
};

export const IconOnly: Story = {
  args: {
    variant: "outline",
    icon: Settings,
    children: "Settings",
  },
};

export const Disabled: Story = {
  args: {
    variant: "primary",
    children: "Button",
    disabled: true,
  },
};

export const FullWidth: Story = {
  args: {
    variant: "primary",
    fullWidth: true,
    icon: ArrowRight,
    children: "Open Dashboard",
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
};
