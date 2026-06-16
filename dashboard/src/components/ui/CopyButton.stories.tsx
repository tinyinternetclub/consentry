import type { Meta, StoryObj } from "@storybook/react";
import CopyButton from "./CopyButton";

const meta: Meta<typeof CopyButton> = {
  title: "Design System/CopyButton",
  component: CopyButton,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component: "A button that copies text to the clipboard and shows a brief confirmation.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CopyButton>;

export const Default: Story = {
  args: {
    text: "Hello, world!",
  },
  decorators: [
    (Story) => (
      <div className="bg-neutral-900 p-4 rounded-md">
        <Story />
      </div>
    ),
  ],
};

export const OnLight: Story = {
  args: {
    text: "Hello, world!",
  },
  decorators: [
    (Story) => (
      <div className="bg-white p-4 rounded-md border border-neutral-200">
        <Story />
      </div>
    ),
  ],
};
