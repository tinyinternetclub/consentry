import type { Meta, StoryObj } from "@storybook/react";
import EventTable from "./EventTable";

const sampleRows = [
  { timestamp: "2025-04-28 14:32:10", agent: "claude-desktop", server: "filesystem", tool: "read_file", risk: "low" as const },
  { timestamp: "2025-04-28 14:31:05", agent: "claude-code", server: "shell", tool: "bash", risk: "medium" as const },
  { timestamp: "2025-04-28 14:30:00", agent: "claude-desktop", server: "github", tool: "http_post", risk: "high" as const },
  { timestamp: "2025-04-28 14:28:22", agent: "claude-code", server: "filesystem", tool: "write_file", risk: "critical" as const },
  { timestamp: "2025-04-28 14:25:15", agent: "claude-desktop", server: "filesystem", tool: "read_file", risk: "low" as const },
];

const meta: Meta<typeof EventTable> = {
  title: "Design System/EventTable",
  component: EventTable,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "A table displaying tool call events with timestamps, agents, risk levels, and optional resolution controls. Supports filter bar and footer.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof EventTable>;

export const Default: Story = {
  args: {
    rows: sampleRows,
  },
};

export const Empty: Story = {
  args: {
    rows: [],
  },
};

export const SingleRow: Story = {
  args: {
    rows: [sampleRows[0]],
  },
};

export const WithResolution: Story = {
  args: {
    rows: sampleRows,
    showResolution: true,
  },
};

export const WithFilterBar: Story = {
  args: {
    rows: sampleRows,
    showFilterBar: true,
    filterOptions: {
      Risk: ["Low", "Medium", "High", "Critical"],
      Agent: ["claude-desktop", "claude-code"],
      Tool: ["read_file", "bash", "http_post", "write_file"],
    },
  },
};

export const WithFooter: Story = {
  args: {
    rows: sampleRows,
    showFooter: true,
    footerLeft: <span>Showing 5 of 128 events</span>,
    footerRight: <span>Page 1 of 26</span>,
  },
};

export const FullFeatured: Story = {
  args: {
    rows: sampleRows,
    showResolution: true,
    showFilterBar: true,
    filterOptions: {
      Risk: ["Low", "Medium", "High", "Critical"],
      Agent: ["claude-desktop", "claude-code"],
    },
    showFooter: true,
    footerLeft: <span>Showing 5 of 128 events</span>,
    footerRight: <span>Page 1 of 26</span>,
  },
};

const manyRows = Array.from({ length: 50 }, (_, i) => ({
  timestamp: `2025-04-28 ${String(14 - Math.floor(i / 60)).padStart(2, "0")}:${String(59 - (i % 60)).padStart(2, "0")}:00`,
  agent: i % 3 === 0 ? "claude-desktop" : "claude-code",
  server: ["filesystem", "shell", "github", "notion", "search"][i % 5],
  tool: ["read_file", "bash", "http_post", "write_file", "search"][i % 5],
  risk: (["low", "medium", "high", "critical"] as const)[i % 4],
}));

export const ManyRows: Story = {
  args: {
    rows: manyRows,
    showFooter: true,
    footerLeft: <span>Showing 50 of 50 events</span>,
  },
};
