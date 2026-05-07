import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import SidePanel from "./SidePanel";
import Button from "./Button";

const meta: Meta<typeof SidePanel> = {
  title: "UI/SidePanel",
  component: SidePanel,
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "A slide-in panel anchored to the right edge of the viewport. " +
          "Includes a backdrop, close button, and Escape key dismissal. " +
          "Content is passed as children into a scrollable body.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof SidePanel>;

function InteractiveSidePanelStory() {
  const [open, setOpen] = useState(false);
  return (
    <div className="p-8">
      <Button onClick={() => setOpen(true)}>Open panel</Button>
      <SidePanel open={open} onClose={() => setOpen(false)} title="ha.set_thermostat">
        <div className="space-y-4 text-sm text-neutral-600 dark:text-neutral-400">
          <p>Sets the living room thermostat to 72°F.</p>
          <p>This is a placeholder for detailed consent information.</p>
        </div>
      </SidePanel>
    </div>
  );
}

function RichContentSidePanelStory() {
  const [open, setOpen] = useState(true);
  return (
    <div className="p-8">
      <Button onClick={() => setOpen(true)}>Open panel</Button>
      <SidePanel open={open} onClose={() => setOpen(false)} title="notion.query_database">
        <div className="space-y-6">
          <div>
            <p className="text-xs text-neutral-400 uppercase tracking-wider mb-1">Summary</p>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              Queries the Projects database for items with status "In Progress".
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-400 uppercase tracking-wider mb-1">Risk</p>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">Low — data read only</p>
          </div>
          <div>
            <p className="text-xs text-neutral-400 uppercase tracking-wider mb-1">Agent</p>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">research-bot</p>
          </div>
          <div>
            <p className="text-xs text-neutral-400 uppercase tracking-wider mb-2">Policy rules triggered</p>
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 p-3 text-sm text-neutral-600 dark:text-neutral-400">
              data_read_require_consent — Database reads require consent.
            </div>
          </div>
        </div>
      </SidePanel>
    </div>
  );
}

export const Interactive: Story = {
  name: "Open / close",
  render: () => <InteractiveSidePanelStory />,
};

export const WithRichContent: Story = {
  name: "With rich content",
  render: () => <RichContentSidePanelStory />,
};
