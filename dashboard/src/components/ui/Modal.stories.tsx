import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import Modal from "./Modal";
import Button from "./Button";

const meta: Meta<typeof Modal> = {
  title: "Design System/Modal",
  component: Modal,
  tags: ["autodocs"],
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "An overlay dialog with backdrop, close button, and configurable size. Supports sm, md, and lg widths.",
      },
    },
  },
  argTypes: {
    size: {
      control: "select",
      options: ["sm", "md", "lg"],
    },
    onClose: { action: "closed" },
  },
};

export default meta;
type Story = StoryObj<typeof Modal>;

export const Small: Story = {
  args: {
    open: true,
    onClose: () => {},
    title: "Confirm Action",
    size: "sm",
    children: (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">Are you sure you want to proceed with this action?</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="default">Cancel</Button>
          <Button variant="primary" size="default">Confirm</Button>
        </div>
      </div>
    ),
  },
};

export const Medium: Story = {
  args: {
    open: true,
    onClose: () => {},
    title: "Event Details",
    size: "md",
    children: (
      <div className="space-y-4">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Agent</p>
          <p className="text-sm text-slate-900 mt-1">claude-desktop</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Tool</p>
          <p className="text-sm text-slate-900 mt-1 font-mono">read_file</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Timestamp</p>
          <p className="text-sm text-slate-900 mt-1">2025-04-28 14:32:10</p>
        </div>
      </div>
    ),
  },
};

export const Large: Story = {
  args: {
    open: true,
    onClose: () => {},
    title: "Policy Configuration",
    size: "lg",
    children: (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-sm font-medium text-slate-900">Policy Name</p>
            <p className="text-xs text-slate-500 mt-1">Default Restrictive</p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-sm font-medium text-slate-900">Severity</p>
            <p className="text-xs text-slate-500 mt-1">High</p>
          </div>
        </div>
        <p className="text-sm text-slate-600">This policy restricts all high-risk operations and requires explicit user consent for medium-risk actions.</p>
      </div>
    ),
  },
};

export const Interactive: Story = {
  render: function Render() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button variant="primary" onClick={() => setOpen(true)}>Open Modal</Button>
        <Modal open={open} onClose={() => setOpen(false)} title="Interactive Modal">
          <p className="text-sm text-slate-600">This modal can be opened and closed interactively in Storybook.</p>
        </Modal>
      </>
    );
  },
};
