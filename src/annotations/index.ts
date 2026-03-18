import crypto from "crypto";
import { getDb } from "../db/index.js";
import type { Tool } from "../proxy/index.js";

export type RiskType =
  | "filesystem_path"
  | "network_target"
  | "shell_command"
  | "persistence_schedule"
  | "unknown";
type Confidence = "high" | "medium" | "low" | "none";

interface Classification {
  riskType: RiskType;
  confidence: Confidence;
}

export function classifyArgument(
  argName: string,
  description: string = "",
): Classification {
  const riskTypes: { risk: RiskType; signals: string[] }[] = [
    {
      risk: "filesystem_path",
      signals: ["path", "file", "directory", "dir", "folder"],
    },
    {
      risk: "network_target",
      signals: ["url", "endpoint", "domain", "host"],
    },
    {
      risk: "shell_command",
      signals: ["command", "cmd", "script", "shell"],
    },
    {
      risk: "persistence_schedule",
      signals: ["schedule", "cron", "interval"],
    },
  ];

  const name = argName.toLowerCase();
  const desc = description.toLowerCase();

  for (let { risk, signals } of riskTypes) {
    if (signals.some((signal: string) => name.includes(signal))) {
      return { riskType: risk, confidence: "high" } as Classification;
    }
  }
  for (let { risk, signals } of riskTypes) {
    if (signals.some((signal: string) => desc.includes(signal))) {
      return { riskType: risk, confidence: "low" } as Classification;
    }
  }
  return { riskType: "unknown", confidence: "none" };
}

// ─────────────────────────────────────────────────────────────────────────────

// Called by the proxy whenever a tools/list response is intercepted.
// Stores one annotation row per argument of each tool.
export function handleToolsList(
  serverCommand: string,
  tools: Tool[],
): void {
  const db = getDb();
  const serverId = crypto
    .createHash("sha256")
    .update(serverCommand)
    .digest("hex")
    .slice(0, 16);

  const insert = db.prepare(`
    INSERT OR REPLACE INTO tool_annotations
      (id, server_id, tool_name, argument_name, risk_type, confidence, source, created_at, updated_at)
    VALUES
      (@id, @serverId, @toolName, @argName, @riskType, @confidence, 'heuristic', datetime('now'), datetime('now'))
  `);

  const insertMany = db.transaction(
    (rows: Parameters<typeof insert.run>[0][]) => {
      for (const row of rows) insert.run(row);
    },
  );

  const rows = [];

  for (const tool of tools) {
    const properties = tool.inputSchema?.properties ?? {};
    const entries = Object.entries(properties);

    if (entries.length === 0) {
      // Zero-argument tool — store a sentinel so policy knows this tool exists
      rows.push({
        id: crypto.randomUUID(),
        serverId,
        toolName: tool.name,
        argName: '__no_args__',
        riskType: 'unknown' as RiskType,
        confidence: 'none' as Confidence,
      });
      continue;
    }

    for (const [argName, argSchema] of entries) {
      const { riskType, confidence } = classifyArgument(
        argName,
        argSchema.description,
      );

      rows.push({
        id: crypto.randomUUID(),
        serverId,
        toolName: tool.name,
        argName,
        riskType,
        confidence,
      });
    }
  }

  insertMany(rows);

  process.stderr.write(
    `[consentry] annotated ${tools.length} tools (${rows.length} arguments) for server ${serverId}\n`,
  );
}
