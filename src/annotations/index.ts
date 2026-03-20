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

// Finer-grained action classification within a risk category.
// Determined by parsing verbs from the tool name and description.
export type RiskSubtype = "read" | "write" | "delete" | "execute" | "network_send" | "unknown";
export type SubtypeConfidence = "high" | "medium" | "low";

// Verb → subtype mapping, ordered by specificity.
// High-confidence verbs are unambiguous in virtually all MCP servers.
// Medium-confidence verbs usually mean this subtype but have edge cases.
const VERB_SUBTYPES: { subtype: RiskSubtype; confidence: SubtypeConfidence; verbs: string[] }[] = [
  // DELETE — most specific, check first
  {
    subtype: "delete",
    confidence: "high",
    verbs: ["delete", "remove", "drop", "unlink", "destroy", "purge"],
  },
  // EXECUTE
  {
    subtype: "execute",
    confidence: "high",
    verbs: ["execute", "run", "spawn", "trigger", "deploy"],
  },
  // NETWORK SEND
  {
    subtype: "network_send",
    confidence: "high",
    verbs: ["send", "post", "notify", "upload", "publish", "push"],
  },
  {
    subtype: "network_send",
    confidence: "medium",
    verbs: ["alert", "report", "connect"],
  },
  // WRITE — check before read since write is higher risk
  {
    subtype: "write",
    confidence: "high",
    verbs: ["write", "create", "edit", "overwrite", "set", "put"],
  },
  {
    subtype: "write",
    confidence: "medium",
    verbs: [
      "update", "add", "move", "rename", "copy", "merge", "assign",
      "configure", "provision", "fork", "commit", "stage", "checkout",
      "insert", "append", "modify", "patch", "replace",
    ],
  },
  // READ — broadest, check last
  {
    subtype: "read",
    confidence: "high",
    verbs: [
      "read", "get", "list", "search", "find", "query", "view",
      "show", "fetch", "retrieve", "browse", "inspect",
    ],
  },
  {
    subtype: "read",
    confidence: "medium",
    verbs: [
      "explore", "check", "diff", "log", "status", "scan",
      "look", "display", "open", "describe", "stat",
    ],
  },
];

/**
 * Detect the action subtype of a tool by parsing its name and description
 * for action verbs. Returns the subtype and confidence level.
 *
 * Tool name is weighted higher than description because it's the most
 * intentional signal from the server author.
 */
export function classifyToolSubtype(
  toolName: string,
  toolDescription: string = "",
): { subtype: RiskSubtype; confidence: SubtypeConfidence } {
  const name = toolName.toLowerCase().replace(/[_-]/g, " ");
  const desc = toolDescription.toLowerCase();

  // Check tool name first (higher weight)
  for (const group of VERB_SUBTYPES) {
    for (const verb of group.verbs) {
      // Match verb as a whole word in the tool name
      // e.g. "read" matches "read_file" and "read file" but not "already"
      const wordBoundary = new RegExp(`\\b${verb}\\b`);
      if (wordBoundary.test(name)) {
        return { subtype: group.subtype, confidence: group.confidence };
      }
    }
  }

  // Fall back to description
  for (const group of VERB_SUBTYPES) {
    for (const verb of group.verbs) {
      const wordBoundary = new RegExp(`\\b${verb}\\b`);
      if (wordBoundary.test(desc)) {
        // Description matches are one tier lower confidence
        const lowerConfidence: SubtypeConfidence =
          group.confidence === "high" ? "medium" : "low";
        return { subtype: group.subtype, confidence: lowerConfidence };
      }
    }
  }

  return { subtype: "unknown", confidence: "low" };
}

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
      (id, server_id, tool_name, argument_name, risk_type, confidence, risk_subtype, subtype_confidence, source, created_at, updated_at)
    VALUES
      (@id, @serverId, @toolName, @argName, @riskType, @confidence, @riskSubtype, @subtypeConfidence, 'heuristic', datetime('now'), datetime('now'))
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

    // Classify tool-level subtype once (based on tool name + description)
    const { subtype: riskSubtype, confidence: subtypeConfidence } =
      classifyToolSubtype(tool.name, tool.description);

    if (entries.length === 0) {
      // Zero-argument tool — store a sentinel so policy knows this tool exists
      rows.push({
        id: crypto.randomUUID(),
        serverId,
        toolName: tool.name,
        argName: '__no_args__',
        riskType: 'unknown' as RiskType,
        confidence: 'none' as Confidence,
        riskSubtype,
        subtypeConfidence,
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
        riskSubtype,
        subtypeConfidence,
      });
    }
  }

  insertMany(rows);
  process.stderr.write(
    `[consentry] annotated ${tools.length} tools (${rows.length} arguments) for server ${serverId}\n`,
  );
}
