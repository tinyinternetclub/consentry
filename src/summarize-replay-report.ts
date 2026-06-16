#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

type ReplayEntry = {
  toolName: string;
  connectorName: string | null;
  eventCount: number;
  changedEventCount: number;
  previous: {
    riskType: string | null;
    riskSubtype: string | null;
    classifiedBy: string | null;
  };
  replayed: {
    source: "catalog" | "ai" | "unresolved";
    riskType: string | null;
    riskSubtype: string | null;
    confidence: string | null;
    reason: string | null;
  };
};

type ReplayReport = {
  generatedAt: string;
  toolCount: number;
  toolsWithClassificationChanges: number;
  toolsWithEventOutcomeChanges: number;
  eventOutcomeChanges: number;
  results: ReplayEntry[];
};

const DEFAULT_REPLAY_DIR = path.resolve(process.cwd(), "docs/replay");

function parseArgs(argv: string[]) {
  const inputIndex = argv.indexOf("--in");
  const outputIndex = argv.indexOf("--out");
  if (inputIndex === -1 || !argv[inputIndex + 1]) {
    throw new Error("Usage: summarize-replay-report --in <report.json> [--out <summary.md>]");
  }
  const inputPath = path.resolve(argv[inputIndex + 1]);
  const outputPath =
    outputIndex !== -1 && argv[outputIndex + 1]
      ? path.resolve(argv[outputIndex + 1])
      : path.join(DEFAULT_REPLAY_DIR, "historical-replay-summary.md");
  return { inputPath, outputPath };
}

function formatTool(entry: ReplayEntry): string {
  const connector = entry.connectorName ? ` (${entry.connectorName})` : "";
  return `- \`${entry.toolName}\`${connector}: ${entry.eventCount} event(s), ${entry.changedEventCount} changed event(s), now \`${entry.replayed.riskType ?? "unknown"}/${entry.replayed.riskSubtype ?? "unknown"}\` via \`${entry.replayed.source}\``;
}

function main() {
  const { inputPath, outputPath } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const report = JSON.parse(fs.readFileSync(inputPath, "utf8")) as ReplayReport;

  const falsePositives = report.results
    .filter((entry) => entry.replayed.riskType === "none" && entry.changedEventCount > 0)
    .sort((a, b) => b.changedEventCount - a.changedEventCount);

  const filesystemTools = report.results
    .filter((entry) => entry.replayed.riskType === "filesystem_path")
    .sort((a, b) => b.eventCount - a.eventCount);

  const higherRiskTools = report.results
    .filter((entry) =>
      entry.replayed.riskType === "shell_command" ||
      entry.replayed.riskType === "persistence_schedule" ||
      entry.replayed.riskType === "network_target"
    )
    .sort((a, b) => b.eventCount - a.eventCount);

  const changedTools = report.results
    .filter((entry) =>
      entry.previous.riskType !== entry.replayed.riskType ||
      entry.previous.riskSubtype !== entry.replayed.riskSubtype ||
      entry.previous.classifiedBy !== entry.replayed.source
    )
    .sort((a, b) => b.changedEventCount - a.changedEventCount);

  const lines = [
    "# Historical Replay Summary",
    "",
    `Generated: ${report.generatedAt}`,
    "",
    `- Tools replayed: ${report.toolCount}`,
    `- Tools with classification changes: ${report.toolsWithClassificationChanges}`,
    `- Tools with event outcome changes: ${report.toolsWithEventOutcomeChanges}`,
    `- Event outcome changes: ${report.eventOutcomeChanges}`,
    "",
    "## Fixed False Positives",
    "",
    ...(falsePositives.length > 0 ? falsePositives.map(formatTool) : ["- None"]),
    "",
    "## Newly Recognized Filesystem Tools",
    "",
    ...(filesystemTools.length > 0 ? filesystemTools.map(formatTool) : ["- None"]),
    "",
    "## Newly Recognized Higher-Risk Tools",
    "",
    ...(higherRiskTools.length > 0 ? higherRiskTools.map(formatTool) : ["- None"]),
    "",
    "## All Classification Changes",
    "",
    ...(changedTools.length > 0 ? changedTools.map(formatTool) : ["- None"]),
    "",
  ];

  fs.writeFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
  console.log(`Wrote replay summary to ${outputPath}`);
}

main();
