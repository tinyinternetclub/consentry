import crypto from "crypto";
import { getDb } from "../db/index.js";
import type { Tool } from "../proxy/index.js";

export type RiskType =
  | "filesystem_path"
  | "network_target"
  | "shell_command"
  | "persistence_schedule"
  // Affirmatively classified as having no system side effects (sandboxed,
  // in-session tools). Distinct from "unknown" (not yet classified).
  | "none"
  | "unknown";
type Confidence = "high" | "medium" | "low" | "none";

// Finer-grained action classification within a risk category.
// Determined by parsing verbs from the tool name and description.
export type RiskSubtype = "read" | "write" | "delete" | "execute" | "network_send" | "unknown";
export type SubtypeConfidence = "high" | "medium" | "low";

// Verb → subtype mapping, ordered by specificity.
// High-confidence verbs are unambiguous in virtually all MCP servers.
// Medium-confidence verbs usually mean this subtype but have edge cases.
const verbRegexCache = new Map<string, RegExp>();
function getVerbRegex(verb: string): RegExp {
  let re = verbRegexCache.get(verb);
  if (!re) {
    re = new RegExp(`\\b${verb}\\b`);
    verbRegexCache.set(verb, re);
  }
  return re;
}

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
    verbs: ["send", "post", "notify", "upload", "publish", "push", "reply", "respond"],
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

  for (const group of VERB_SUBTYPES) {
    for (const verb of group.verbs) {
      if (getVerbRegex(verb).test(name)) {
        return { subtype: group.subtype, confidence: group.confidence };
      }
    }
  }

  for (const group of VERB_SUBTYPES) {
    for (const verb of group.verbs) {
      if (getVerbRegex(verb).test(desc)) {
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

  for (const { risk, signals } of riskTypes) {
    if (signals.some((signal: string) => name.includes(signal))) {
      return { riskType: risk, confidence: "high" } as Classification;
    }
  }
  for (const { risk, signals } of riskTypes) {
    if (signals.some((signal: string) => desc.includes(signal))) {
      return { riskType: risk, confidence: "low" } as Classification;
    }
  }
  return { riskType: "unknown", confidence: "none" };
}

// ─────────────────────────────────────────────────────────────────────────────

interface AnnotationRow {
  id: string;
  serverId: string;
  toolName: string;
  argName: string;
  riskType: RiskType;
  confidence: Confidence;
  riskSubtype: RiskSubtype;
  subtypeConfidence: SubtypeConfidence;
}

/**
 * Shared storage: insert annotation rows into the DB in a single transaction.
 * Used by both the stdio proxy (handleToolsList) and the hook handler
 * (annotateFromToolCall).
 */
function storeAnnotations(rows: AnnotationRow[], source: string = 'unclassified'): void {
  if (rows.length === 0) return;
  const db = getDb();

  const validSources = ['unclassified', 'manual', 'catalog', 'ai'];
  const safeSource = validSources.includes(source) ? source : 'unclassified';

  const insert = db.prepare(`
    INSERT OR REPLACE INTO tool_annotations
      (id, server_id, tool_name, argument_name, risk_type, confidence, risk_subtype, subtype_confidence, source, created_at, updated_at)
    VALUES
      (@id, @serverId, @toolName, @argName, @riskType, @confidence, @riskSubtype, @subtypeConfidence, '${safeSource}', datetime('now'), datetime('now'))
  `);

  const insertMany = db.transaction(
    (items: Parameters<typeof insert.run>[0][]) => {
      for (const item of items) insert.run(item);
    },
  );

  insertMany(rows);
}

/**
 * Build annotation rows for a single tool from its metadata.
 * Accepts partial metadata — works with full schema (from tools/list)
 * or just a tool name + argument keys (from a hook call).
 */
function buildToolAnnotationRows(
  serverId: string,
  toolName: string,
  args: Array<{ name: string; description?: string }>,
  toolDescription?: string,
): AnnotationRow[] {
  const { subtype: riskSubtype, confidence: subtypeConfidence } =
    classifyToolSubtype(toolName, toolDescription);

  if (args.length === 0) {
    return [{
      id: crypto.randomUUID(),
      serverId,
      toolName,
      argName: '__no_args__',
      riskType: 'unknown' as RiskType,
      confidence: 'none' as Confidence,
      riskSubtype,
      subtypeConfidence,
    }];
  }

  return args.map(arg => {
    const { riskType, confidence } = classifyArgument(arg.name, arg.description);
    return {
      id: crypto.randomUUID(),
      serverId,
      toolName,
      argName: arg.name,
      riskType,
      confidence,
      riskSubtype,
      subtypeConfidence,
    };
  });
}

// Called by the proxy whenever a tools/list response is intercepted.
// Stores one annotation row per argument of each tool.
export function handleToolsList(
  serverId: string,
  tools: Tool[],
): void {
  const rows: AnnotationRow[] = [];

  for (const tool of tools) {
    const properties = tool.inputSchema?.properties ?? {};
    const args = Object.entries(properties).map(([name, schema]) => ({
      name,
      description: schema.description,
    }));
    rows.push(...buildToolAnnotationRows(serverId, tool.name, args, tool.description));
  }

  storeAnnotations(rows);
  storeToolMetadata(serverId, null, tools);
  process.stderr.write(
    `[consentry] annotated ${tools.length} tools (${rows.length} arguments) for server ${serverId}\n`,
  );
}

/**
 * Persist tool descriptions and parameter schemas to the tool_metadata table.
 * Called from handleToolsList (local proxy) and can be called independently
 * for remote connectors when metadata is available from other sources.
 *
 * Does NOT overwrite AI-resolved or manual classifications — only updates
 * description/parameters and unclassified placeholder rows.
 */
export function storeToolMetadata(
  connectorId: string,
  connectorName: string | null,
  tools: Tool[],
): void {
  const db = getDb();

  for (const tool of tools) {
    const { subtype, confidence } = classifyToolSubtype(tool.name, tool.description);

    // Check if a classification already exists from AI or manual source for
    // THIS connector's copy of the tool (same name on another connector is a
    // different row and must not influence this one).
    const existing = db.prepare(
      `SELECT classified_by FROM tool_metadata WHERE tool_name = ? AND connector_id = ?`
    ).get(tool.name, connectorId) as { classified_by: string } | undefined;

    const preserveClassification = existing?.classified_by === 'ai' || existing?.classified_by === 'manual';

    if (preserveClassification) {
      // Update description/params but keep the existing classification
      db.prepare(`
        UPDATE tool_metadata
        SET connector_name = COALESCE(?, connector_name),
            description = ?, parameters_json = ?, updated_at = datetime('now')
        WHERE tool_name = ? AND connector_id = ?
      `).run(
        connectorName,
        tool.description ?? null,
        tool.inputSchema ? JSON.stringify(tool.inputSchema) : null,
        tool.name,
        connectorId,
      );
    } else {
      // Insert or replace as an unclassified placeholder (risk_type null until
      // the catalog or AI resolves it)
      db.prepare(`
        INSERT OR REPLACE INTO tool_metadata
          (tool_name, connector_id, connector_name, description, parameters_json,
           risk_type, risk_subtype, risk_confidence, classified_by, model_used,
           created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unclassified', NULL, datetime('now'), datetime('now'))
      `).run(
        tool.name,
        connectorId,
        connectorName,
        tool.description ?? null,
        tool.inputSchema ? JSON.stringify(tool.inputSchema) : null,
        null,  // risk_type filled by AI classification later if needed
        subtype !== 'unknown' ? subtype : null,
        subtype !== 'unknown' ? confidence : null,
      );
    }
  }
}

/**
 * Just-in-time annotation from a hook call. When a PreToolUse hook fires for
 * a remote connector tool, we only have the tool name and the argument keys
 * (from tool_input). This function checks whether annotations already exist;
 * if not, it creates them from whatever we have.
 *
 * Returns the serverId for downstream use.
 */
export function annotateFromToolCall(
  serverId: string,
  toolName: string,
  toolInput: Record<string, unknown>,
  catalogOverride?: { riskType: string; riskSubtype: string; confidence: string; description: string } | null,
): void {
  const db = getDb();

  // Check if we already have annotations for this tool
  const existing = db.prepare(
    `SELECT COUNT(*) as count FROM tool_annotations WHERE server_id = ? AND tool_name = ?`
  ).get(serverId, toolName) as { count: number } | undefined;

  if (existing && existing.count > 0) {
    // If the override is better than what we stored, upgrade the existing annotations.
    // A seed-catalog "none" is now a genuine in-memory classification (golden
    // taxonomy), so it's a legitimate upgrade target — no longer special-cased.
    if (catalogOverride) {
      const unknownCount = db.prepare(
        `SELECT COUNT(*) as count FROM tool_annotations WHERE server_id = ? AND tool_name = ? AND risk_type = 'unknown'`
      ).get(serverId, toolName) as { count: number };

      if (unknownCount.count === existing.count) {
        db.prepare(
          `UPDATE tool_annotations SET risk_type = ?, risk_subtype = ?, confidence = ?, subtype_confidence = ?, updated_at = datetime('now')
           WHERE server_id = ? AND tool_name = ? AND risk_type = 'unknown'`
        ).run(catalogOverride.riskType, catalogOverride.riskSubtype, catalogOverride.confidence, catalogOverride.confidence, serverId, toolName);

        db.prepare(
          `UPDATE tool_metadata SET risk_type = ?, risk_subtype = ?, risk_confidence = ?, updated_at = datetime('now')
           WHERE tool_name = ? AND connector_id = ? AND (risk_type IS NULL OR risk_type = 'unknown') AND classified_by != 'ai'`
        ).run(catalogOverride.riskType, catalogOverride.riskSubtype, catalogOverride.confidence, toolName, serverId);
      }
    }

    // Check for any new argument keys we haven't seen
    const knownArgs = db.prepare(
      `SELECT argument_name FROM tool_annotations WHERE server_id = ? AND tool_name = ?`
    ).all(serverId, toolName) as Array<{ argument_name: string }>;

    const knownSet = new Set(knownArgs.map(r => r.argument_name));
    const newArgs = Object.keys(toolInput).filter(k => !knownSet.has(k));

    if (newArgs.length > 0) {
      const rows = buildToolAnnotationRows(
        serverId,
        toolName,
        newArgs.map(name => ({ name })),
      );
      storeAnnotations(rows);
    }
    return;
  }

  // First encounter — annotate from argument keys
  const argKeys = Object.keys(toolInput);

  if (catalogOverride) {
    db.prepare(`
      INSERT OR REPLACE INTO tool_metadata
        (tool_name, connector_id, connector_name, description, parameters_json,
         risk_type, risk_subtype, risk_confidence, classified_by, model_used,
         created_at, updated_at)
      VALUES (?, ?, NULL, ?, NULL, ?, ?, ?, 'catalog', NULL, datetime('now'), datetime('now'))
    `).run(
      toolName,
      serverId,
      catalogOverride.description,
      catalogOverride.riskType,
      catalogOverride.riskSubtype,
      catalogOverride.confidence,
    );

    // Catalog hit — use the seed classification for all arguments. A "none"
    // riskType now sticks (golden taxonomy = genuine in-memory tool); we no
    // longer rewrite it to "unknown" to force re-evaluation.
    const rows: AnnotationRow[] = argKeys.map(argName => ({
      id: crypto.randomUUID(),
      serverId,
      toolName,
      argName,
      riskType: catalogOverride.riskType as RiskType,
      confidence: catalogOverride.confidence as Confidence,
      riskSubtype: catalogOverride.riskSubtype as RiskSubtype,
      subtypeConfidence: catalogOverride.confidence as SubtypeConfidence,
    }));
    storeAnnotations(rows);
  } else {
    const rows = buildToolAnnotationRows(
      serverId,
      toolName,
      argKeys.map(name => ({ name })),
    );
    storeAnnotations(rows);
  }
}
