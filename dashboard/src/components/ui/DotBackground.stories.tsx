import type { Meta, StoryObj } from "@storybook/react";
import { DotBackground } from "./DotBackground";

const meta: Meta<typeof DotBackground> = {
  title: "Design System/DotBackground",
  component: DotBackground,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof DotBackground>;

export const Default: Story = {
  args: {
    children: (
      <div className="flex items-center justify-center h-64 text-neutral-500 font-mono text-sm">
        Content with dot pattern behind it
      </div>
    ),
  },
};