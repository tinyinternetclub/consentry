import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import ConsentTable, { ConsentRow } from "./ConsentTable";

const SAMPLE_ROWS: ConsentRow[] = [
  {
    timestamp: "Apr 26, 2:42 PM",
    server: "home_assistant",
    tool: "ha.set_thermostat",
    risk: "medium",
    summary: "Sets the living room thermostat to 72°F.",
    status: "pending",
    scope: "once",
    riskCategory: "smart_home",
    riskSubtype: "device_control",
    policyRulesCount: 2,
    policyRules: [
      {
        rule: "smart_home_require_consent",
        riskCategory: "smart_home",
        riskLevel: "medium",
        reason: "Smart home device control requires explicit approval before changes are applied.",
      },
      {
        rule: "physical_environment_change",
        riskCategory: "smart_home",
        riskLevel: "low",
        reason: "This action modifies a physical setting in your environment.",
      },
    ],
    agent: "Main Assistant",
    triggerSource: "mcp_call",
    declaredIntent: "Adjust home comfort settings",
    intentMatch: "match",
    intentMatchReason: "Tool action aligns with declared intent.",
    id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    reason: "Policy requires consent for thermostat changes.",
  },
  {
    timestamp: "Apr 25, 11:15 AM",
    server: "notion",
    tool: "notion.query_database",
    risk: "low",
    summary: "Queries the Projects database for items with status In Progress.",
    status: "pending",
    scope: "once",
    riskCategory: "data_read",
    agent: "research-bot",
    id: "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    reason: "Policy requires consent for database reads.",
  },
];

const meta: Meta<typeof ConsentTable> = {
  title: "Dashboard/ConsentTable",
  component: ConsentTable,
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "Displays pending consent requests with risk badges, resolution dropdowns, and row-level checkboxes. " +
          "Clicking a row fires `onRowClick` with the full row data for a detail panel.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ConsentTable>;

function ConsentTableRowClickStory() {
  const [selected, setSelected] = useState<ConsentRow | null>(null);
  return (
    <div className="space-y-4">
      <ConsentTable rows={SAMPLE_ROWS} onRowClick={setSelected} />
      {selected && (
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 p-4 text-sm text-neutral-600 dark:text-neutral-400">
          Selected: <span className="font-medium text-neutral-900 dark:text-neutral-100">{selected.tool}</span>
          {" — "}{selected.summary}
        </div>
      )}
    </div>
  );
}

export const Default: Story = {
  name: "With rows",
  args: {
    rows: SAMPLE_ROWS,
  },
};

export const Empty: Story = {
  name: "Empty state",
  args: {
    rows: [],
  },
};

export const WithRowClick: Story = {
  name: "Row click (interactive)",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => <ConsentTableRowClickStory />,
};
