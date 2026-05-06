import type { Meta, StoryObj } from "@storybook/react";
import EventTable from "./EventTable";

const sampleRows = [
  { timestamp: "2025-04-28 14:32:10", agent: "claude-desktop", server: "Filesystem", tool: "read_file", risk: "low" as const, category: "filesystem", summary: "Read the active project brief from disk." },
  { timestamp: "2025-04-28 14:31:05", agent: "claude-code", server: "Shell", tool: "bash", risk: "medium" as const, category: "shell", summary: "Executed a local shell command to inspect repo state." },
  { timestamp: "2025-04-28 14:30:00", agent: "claude-desktop", server: "GitHub", tool: "http_post", risk: "high" as const, category: "network", summary: "Posted a remote request to update issue metadata." },
  { timestamp: "2025-04-28 14:28:22", agent: "claude-code", server: "Filesystem", tool: "write_file", risk: "critical" as const, category: "filesystem", summary: "Modified a protected config file in the workspace." },
  { timestamp: "2025-04-28 14:25:15", agent: "claude-desktop", server: "Filesystem", tool: "read_file", risk: "low" as const, category: "filesystem", summary: "Opened a markdown note for context." },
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

export const WithStatus: Story = {
  args: {
    rows: sampleRows.map((r, i) => ({
      ...r,
      status: ["allowed", "requires_consent", "blocked", "allowed_once", "allowed_session"][i % 5],
      resolution: ["allow_once", "allow_session", "deny", "pending", "expired"][i % 5],
    })),
  },
};

export const WithFilterBar: Story = {
  args: {
    rows: sampleRows,
    showFilterBar: true,
    filterOptions: {
      Agent: ["claude-desktop", "claude-code"],
      Server: ["Filesystem", "GitHub", "Shell"],
      Categories: ["filesystem", "network", "shell"],
      Level: ["Low", "Medium", "High", "Critical"],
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
    showFilterBar: true,
    filterOptions: {
      Agent: ["claude-desktop", "claude-code"],
      Server: ["Filesystem", "GitHub", "Shell"],
      Categories: ["filesystem", "network", "shell"],
      Level: ["Low", "Medium", "High", "Critical"],
    },
    showFooter: true,
    footerLeft: <span>Showing 5 of 128 events</span>,
    footerRight: <span>Page 1 of 26</span>,
  },
};

const manyRows = Array.from({ length: 50 }, (_, i) => ({
  timestamp: `2025-04-28 ${String(14 - Math.floor(i / 60)).padStart(2, "0")}:${String(59 - (i % 60)).padStart(2, "0")}:00`,
  agent: i % 3 === 0 ? "claude-desktop" : "claude-code",
  server: ["Filesystem", "Shell", "GitHub", "Notion", "Search"][i % 5],
  tool: ["read_file", "bash", "http_post", "write_file", "search"][i % 5],
  risk: (["low", "medium", "high", "critical"] as const)[i % 4],
  category: (["filesystem", "shell", "network", "filesystem", "network"])[i % 5],
  summary: [
    "Read a local file for context.",
    "Executed a shell command.",
    "Sent an API request.",
    "Wrote an output file.",
    "Queried a remote search provider.",
  ][i % 5],
}));

export const ManyRows: Story = {
  args: {
    rows: manyRows,
    showFooter: true,
    footerLeft: <span>Showing 50 of 50 events</span>,
  },
};
