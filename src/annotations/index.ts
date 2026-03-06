import crypto from "crypto";
import { getDb } from "../db/index.js";
import type { Tool } from "../proxy/index.js";

type RiskType =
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

// ─── YOUR WORK ───────────────────────────────────────────────────────────────
//
// Given an argument name and its description from the tool's JSON schema,
// return a risk type and confidence level.
//
// The heuristic rules are in your spec (section 2.3). Implement them here.
// Two signals to check, in order:
//   1. Does the argument *name* match a known pattern? (high confidence)
//   2. Does the argument *description* mention a risky concept? (low confidence)
//   3. If nothing matches, return 'unknown' / 'none'
//
export function classifyArgument(
  argName: string,
  description: string = "",
): Classification {
  // TODO: implement heuristic rules from spec section 2.3

  // Create an object where the keys are the syntax safe risk types
  // Each keys obj has the risk type that matches the expected type
  // and the values (signals) for that risk type
  const riskTypes = {
    filesystemPath: {
      name: "filesystem_path",
      signals: ["path", "file", "directory", "dir", "folder"],
    },
    networkTarget: {
      name: "network_target",
      signals: ["url", "endpoint", "domain", "host"],
    },
    shellCommand: {
      name: "shell_command",
      signals: ["command", "cmd", "script", "shell"],
    },
    persistenceSchedule: {
      name: "persistence_schedule",
      signals: ["schedule", "cron", "interval"],
    },
  };

  const lowerName = argName.toLowerCase();
  const lowerDescription = description.toLowerCase();

  let name = "";
  let descriptionMatch = false;

  for (const [_, riskProps] of Object.entries(riskTypes)) {
    for (const signal of riskProps.signals) {
      if (lowerName.includes(signal)) {
        name = riskProps.name;
      }
      if (lowerDescription.includes(signal)) {
        descriptionMatch = true;
      }
    }

    if (name) {
      return {
        riskType: name,
        confidence: "high",
      } as Classification;
    }

    if (descriptionMatch) {
      return {
        riskType: riskProps.name,
        confidence: "low",
      } as Classification;
    }
  }

  return { riskType: "unknown", confidence: "none" };
}
// ─────────────────────────────────────────────────────────────────────────────

// Called by the proxy whenever a tools/list response is intercepted.
// Stores one annotation row per argument of each tool.
export async function handleToolsList(
  serverCommand: string,
  tools: Tool[],
): Promise<void> {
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

    for (const [argName, argSchema] of Object.entries(properties)) {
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
