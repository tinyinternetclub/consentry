#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { initDatabase, getDb } from "./db/index.js";
import { loadConsentryConfig } from "./hooks/config.js";
import { lookupCatalog } from "./catalog/index.js";
import { classifyToolRisk, type IntentApiConfig } from "./intent/index.js";
import { evaluateToolCall } from "./policy/index.js";
import { deriveLayeredRiskClassification } from "./risk-model/index.js";
import { humanizeServerKey } from "./utils/index.js";

type StoredDecision = "allow" | "block" | "require_consent" | "unknown";

type ReplayResolution = {
  toolName: string;
  serverId: string;
  connectorName: string | null;
  previous: {
    riskType: string | null;
    riskSubtype: string | null;
    classifiedBy: string | null;
  };
  replayed: {
    source: "catalog" | "ai" | "preserved" | "unresolved";
    riskType: string | null;
    riskSubtype: string | null;
    confidence: string | null;
    reason: string | null;
  };
  eventCount: number;
  changedEventCount: number;
  decisionChanges: Array<{
    eventId: string;
    timestamp: string;
    storedDecision: string | null;
    replayedDecision: StoredDecision;
    storedRiskCategory: string | null;
    replayedRiskCategory: string;
    toolArgs: Record<string, unknown>;
  }>;
};

const DEFAULT_REPLAY_DIR = path.resolve(process.cwd(), "docs/replay");

function parseArgs(argv: string[]) {
  const outputIndex = argv.indexOf("--out");
  const limitIndex = argv.indexOf("--limit");
  const catalogOnly = argv.includes("--catalog-only");
  return {
    outputPath:
      outputIndex !== -1
        ? path.resolve(argv[outputIndex + 1] ?? "historical-replay-report.json")
        : path.join(DEFAULT_REPLAY_DIR, "historical-replay-report.json"),
    limit:
      limitIndex !== -1
        ? Math.max(Number.parseInt(argv[limitIndex + 1] ?? "0", 10), 0)
        : 0,
    catalogOnly,
  };
}

function safeJsonParse(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Keep replay going on malformed historical payloads.
  }
  return {};
}

function normalizeStoredDecision(raw: string | null): StoredDecision {
  if (raw === "allow" || raw === "allowed" || raw === "allowed_once" || raw === "allowed_session") {
    return "allow";
  }
  if (raw === "block" || raw === "blocked" || raw === "denied") {
    return "block";
  }
  if (raw === "require_consent" || raw === "pending") {
    return "require_consent";
  }
  return "unknown";
}

function toServerContext(row: {
  origin_kind: string | null;
  server_name: string | null;
  server_command: string | null;
}): string {
  if (row.origin_kind === "mcp_remote") return "remote server";
  if (row.server_command && row.server_command.trim()) {
    return `local process (${row.server_command.trim()})`;
  }
  return "local process";
}

function updateReplayClassification(params: {
  serverId: string;
  toolName: string;
  connectorName: string | null;
  description: string | null;
  parametersJson: string | null;
  riskType: string;
  riskSubtype: string;
  confidence: string;
  classifiedBy: "catalog" | "ai";
  modelUsed: string | null;
}) {
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO tool_metadata
      (tool_name, connector_id, connector_name, description, parameters_json,
       risk_type, risk_subtype, risk_confidence, classified_by, model_used,
       created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT created_at FROM tool_metadata WHERE tool_name = ? AND connector_id = ?), datetime('now')), datetime('now'))
  `).run(
    params.toolName,
    params.serverId,
    params.connectorName,
    params.description,
    params.parametersJson,
    params.riskType,
    params.riskSubtype,
    params.confidence,
    params.classifiedBy,
    params.modelUsed,
    params.toolName,
    params.serverId,
  );

  db.prepare(`
    UPDATE tool_annotations
    SET risk_type = ?, risk_subtype = ?, confidence = ?, subtype_confidence = ?, source = ?, updated_at = datetime('now')
    WHERE server_id = ? AND tool_name = ?
  `).run(
    params.riskType,
    params.riskSubtype,
    params.confidence,
    params.confidence,
    params.classifiedBy,
    params.serverId,
    params.toolName,
  );
}

async function main() {
  const { outputPath, limit, catalogOnly } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await initDatabase();
  const db = getDb();
  const cfg = loadConsentryConfig().intentAnalysis;
  const apiConfig: IntentApiConfig | null =
    !catalogOnly && cfg?.baseUrl && cfg?.model
      ? {
          baseUrl: cfg.baseUrl,
          apiKey: cfg.apiKey ?? null,
          model: cfg.model,
          provider: (cfg.provider ?? "openai-compatible") as "anthropic" | "openai-compatible",
          timeoutMs: cfg.timeoutMs ?? 30000,
        }
      : null;

  const tools = db.prepare(`
    SELECT
      de.server_id,
      de.tool_name,
      COUNT(*) AS event_count,
      tm.connector_name,
      tm.description,
      tm.parameters_json,
      tm.risk_type,
      tm.risk_subtype,
      tm.classified_by,
      ho.origin_kind,
      sv.name AS server_name,
      sv.command AS server_command
    FROM decision_events de
    LEFT JOIN tool_metadata tm ON tm.tool_name = de.tool_name AND tm.connector_id = de.server_id
    LEFT JOIN servers sv ON sv.id = de.server_id
    LEFT JOIN hook_observations ho
      ON ho.server_id = de.server_id AND ho.parsed_tool_name = de.tool_name
    WHERE de.server_id IS NOT NULL
      AND de.tool_name IS NOT NULL
    GROUP BY de.server_id, de.tool_name
    ORDER BY event_count DESC, de.tool_name ASC
  `).all() as Array<{
    server_id: string;
    tool_name: string;
    event_count: number;
    connector_name: string | null;
    description: string | null;
    parameters_json: string | null;
    risk_type: string | null;
    risk_subtype: string | null;
    classified_by: string | null;
    origin_kind: string | null;
    server_name: string | null;
    server_command: string | null;
  }>;

  const selectedTools = limit > 0 ? tools.slice(0, limit) : tools;
  const results: ReplayResolution[] = [];

  for (const tool of selectedTools) {
    const catalogEntry = lookupCatalog(tool.tool_name, {
      connectorName: tool.connector_name ?? tool.server_name,
      serverName: tool.server_name,
    });
    let replayed: ReplayResolution["replayed"] = {
      source: "unresolved",
      riskType: null,
      riskSubtype: null,
      confidence: null,
      reason: null,
    };

    if (catalogEntry) {
      replayed = {
        source: "catalog",
        riskType: catalogEntry.riskType,
        riskSubtype: catalogEntry.riskSubtype,
        confidence: catalogEntry.confidence,
        reason: "Matched current seed catalog",
      };
      updateReplayClassification({
        serverId: tool.server_id,
        toolName: tool.tool_name,
        connectorName:
          tool.connector_name ??
          tool.server_name ??
          humanizeServerKey(tool.server_id),
        // Prefer the catalog's own description (the stored row may have none, or
        // a stale/cross-wired one); fall back to whatever was stored.
        description: catalogEntry.description ?? tool.description,
        parametersJson: tool.parameters_json,
        riskType: catalogEntry.riskType,
        riskSubtype: catalogEntry.riskSubtype,
        confidence: catalogEntry.confidence,
        classifiedBy: "catalog",
        modelUsed: null,
      });
    } else if (apiConfig) {
      const aiResult = await classifyToolRisk(
        tool.tool_name,
        tool.description,
        tool.parameters_json,
        apiConfig,
        tool.connector_name ?? tool.server_name ?? humanizeServerKey(tool.server_id),
        toServerContext(tool),
      );
      if (aiResult) {
        replayed = {
          source: "ai",
          riskType: aiResult.riskType,
          riskSubtype: aiResult.riskSubtype,
          confidence: aiResult.confidence,
          reason: aiResult.reason,
        };
        updateReplayClassification({
          serverId: tool.server_id,
          toolName: tool.tool_name,
          connectorName:
            tool.connector_name ??
            tool.server_name ??
            humanizeServerKey(tool.server_id),
          description: tool.description,
          parametersJson: tool.parameters_json,
          riskType: aiResult.riskType,
          riskSubtype: aiResult.riskSubtype,
          confidence: aiResult.confidence,
          classifiedBy: "ai",
          modelUsed: apiConfig.model,
        });
      }
    }

    if (replayed.source === "unresolved" && tool.risk_type) {
      replayed = {
        source: "preserved",
        riskType: tool.risk_type,
        riskSubtype: tool.risk_subtype,
        confidence: null,
        reason: "No current catalog/AI match; preserved existing classification",
      };
    }

    const eventRows = db.prepare(`
      SELECT id, timestamp, decision, risk_category, tool_args_json
      FROM decision_events
      WHERE server_id = ? AND tool_name = ?
      ORDER BY timestamp ASC
    `).all(tool.server_id, tool.tool_name) as Array<{
      id: string;
      timestamp: string;
      decision: string | null;
      risk_category: string | null;
      tool_args_json: string | null;
    }>;

    const decisionChanges: ReplayResolution["decisionChanges"] = [];
    for (const event of eventRows) {
      const toolArgs = safeJsonParse(event.tool_args_json);
      const evaluation = evaluateToolCall(tool.server_id, tool.tool_name, toolArgs);
      const classification = deriveLayeredRiskClassification({
        serverId: tool.server_id,
        toolName: tool.tool_name,
        toolArgs,
        riskCategory: replayed.riskType,
        riskSubtype: replayed.riskSubtype,
        subtypeConfidence: replayed.confidence,
      });
      const storedDecision = normalizeStoredDecision(event.decision);
      const replayedDecision = normalizeStoredDecision(evaluation.decision);
      const replayedRiskCategory =
        replayed.riskType ??
        (classification.toolDomain === "filesystem"
          ? "filesystem_path"
          : classification.toolDomain === "network"
            ? "network_target"
            : classification.toolDomain === "shell"
              ? "shell_command"
              : classification.toolDomain === "persistence"
                ? "persistence_schedule"
                : "unknown");

      if (storedDecision !== replayedDecision || event.risk_category !== replayedRiskCategory) {
        decisionChanges.push({
          eventId: event.id,
          timestamp: event.timestamp,
          storedDecision: event.decision,
          replayedDecision,
          storedRiskCategory: event.risk_category,
          replayedRiskCategory,
          toolArgs,
        });
      }
    }

    results.push({
      toolName: tool.tool_name,
      serverId: tool.server_id,
      connectorName: tool.connector_name ?? tool.server_name,
      previous: {
        riskType: tool.risk_type,
        riskSubtype: tool.risk_subtype,
        classifiedBy: tool.classified_by,
      },
      replayed,
      eventCount: eventRows.length,
      changedEventCount: decisionChanges.length,
      decisionChanges,
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    catalogOnly,
    toolCount: results.length,
    toolsWithClassificationChanges: results.filter((result) =>
      result.previous.riskType !== result.replayed.riskType ||
      result.previous.riskSubtype !== result.replayed.riskSubtype ||
      result.previous.classifiedBy !== result.replayed.source
    ).length,
    toolsWithEventOutcomeChanges: results.filter((result) => result.changedEventCount > 0).length,
    eventOutcomeChanges: results.reduce((sum, result) => sum + result.changedEventCount, 0),
    results,
  };

  fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log(`Wrote replay report to ${outputPath}`);
  console.log(`Tools replayed: ${report.toolCount}`);
  console.log(`Tools with classification changes: ${report.toolsWithClassificationChanges}`);
  console.log(`Tools with event outcome changes: ${report.toolsWithEventOutcomeChanges}`);
  console.log(`Total event outcome changes: ${report.eventOutcomeChanges}`);
}

await main();
