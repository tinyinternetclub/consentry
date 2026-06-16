import type { Meta, StoryObj } from "@storybook/react";
import Card, { CardHeader } from "./Card";

const meta: Meta<typeof Card> = {
  title: "Design System/Card",
  component: Card,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A container with optional header, hover state, and click handler. Used as the base surface for dashboard content sections.",
      },
    },
  },
  argTypes: {
    padding: { control: "boolean" },
    hover: { control: "boolean" },
    onClick: { action: "clicked" },
  },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof Card>;

export const Default: Story = {
  args: {
    children: (
      <div>
        <p className="text-sm text-neutral-700">Card content goes here.</p>
      </div>
    ),
  },
};

export const WithHeader: Story = {
  args: {
    children: (
      <>
        <CardHeader title="Card Title" subtitle="Optional subtitle" />
        <p className="text-sm text-neutral-700">Card body content.</p>
      </>
    ),
  },
};

export const WithHeaderAndAction: Story = {
  args: {
    children: (
      <>
        <CardHeader
          title="Settings"
          subtitle="Manage your preferences"
          action={
            <button className="text-xs text-teal-600 hover:text-teal-700 font-medium">
              Edit
            </button>
          }
        />
        <p className="text-sm text-neutral-700">Card body content.</p>
      </>
    ),
  },
};

export const Hoverable: Story = {
  args: {
    hover: true,
    onClick: undefined,
    children: (
      <div>
        <p className="text-sm font-medium text-neutral-900">Clickable Card</p>
        <p className="text-xs text-neutral-500 mt-1">Hover me to see the effect.</p>
      </div>
    ),
  },
};

export const NoPadding: Story = {
  args: {
    padding: false,
    children: (
      <div className="p-5">
        <p className="text-sm text-neutral-700">Custom padding via children.</p>
      </div>
    ),
  },
};
