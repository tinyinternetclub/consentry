#!/usr/bin/env node
import { initDatabase, getDb } from "./db/index.js";
import { deriveLayeredRiskClassification } from "./risk-model/index.js";
import { evaluateToolCall } from "./policy/index.js";

function safeJsonParse(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function effectiveRiskCategory(
  toolDomain: string,
  fallback: string | null,
  metadataRiskType: string | null,
): string {
  if (metadataRiskType === "none") return "none";
  if (toolDomain === "filesystem") return "filesystem_path";
  if (toolDomain === "network") return "network_target";
  if (toolDomain === "shell") return "shell_command";
  if (toolDomain === "persistence") return "persistence_schedule";
  return fallback ?? "unknown";
}

async function main() {
  await initDatabase();
  const db = getDb();

  const eventRows = db.prepare(`
    SELECT de.id, de.server_id, de.tool_name, de.tool_args_json, tm.risk_type AS metadata_risk_type
    FROM decision_events de
    LEFT JOIN tool_metadata tm ON tm.tool_name = de.tool_name AND tm.connector_id = de.server_id
    WHERE de.server_id IS NOT NULL AND de.tool_name IS NOT NULL
    ORDER BY de.timestamp ASC
  `).all() as Array<{
    id: string;
    server_id: string;
    tool_name: string;
    tool_args_json: string | null;
    metadata_risk_type: string | null;
  }>;

  let eventUpdates = 0;
  for (const row of eventRows) {
    const toolArgs = safeJsonParse(row.tool_args_json);
    const classification = deriveLayeredRiskClassification({
      serverId: row.server_id,
      toolName: row.tool_name,
      toolArgs,
      riskCategory: "unknown",
    });
    const evaluation = evaluateToolCall(row.server_id, row.tool_name, toolArgs);
    const nextRiskCategory = effectiveRiskCategory(
      classification.toolDomain,
      evaluation.riskCategory ?? null,
      row.metadata_risk_type,
    );

    eventUpdates += db.prepare(`
      UPDATE decision_events
      SET risk_category = ?,
          risk_subtype = ?,
          subtype_confidence = ?,
          tool_domain = ?,
          operation_type = ?,
          target_type = ?,
          target_scope = ?,
          classification_confidence = ?,
          policy_rule_triggered = ?
      WHERE id = ?
    `).run(
      nextRiskCategory,
      classification.riskSubtype,
      classification.subtypeConfidence,
      classification.toolDomain,
      classification.operationType,
      classification.targetType,
      classification.targetScope,
      classification.classificationConfidence,
      evaluation.ruleTriggered,
      row.id,
    ).changes;
  }

  const consentRows = db.prepare(`
    SELECT cr.id, cr.server_id, cr.tool_name, cr.execution_summary, tm.risk_type AS metadata_risk_type
    FROM consent_records cr
    LEFT JOIN tool_metadata tm ON tm.tool_name = cr.tool_name AND tm.connector_id = cr.server_id
    WHERE cr.server_id IS NOT NULL AND cr.tool_name IS NOT NULL
    ORDER BY cr.created_at ASC
  `).all() as Array<{
    id: string;
    server_id: string;
    tool_name: string;
    execution_summary: string | null;
    metadata_risk_type: string | null;
  }>;

  let consentUpdates = 0;
  for (const row of consentRows) {
    const toolArgs = safeJsonParse(row.execution_summary);
    const classification = deriveLayeredRiskClassification({
      serverId: row.server_id,
      toolName: row.tool_name,
      toolArgs,
      riskCategory: "unknown",
    });
    const evaluation = evaluateToolCall(row.server_id, row.tool_name, toolArgs);
    const nextRiskCategory = effectiveRiskCategory(
      classification.toolDomain,
      evaluation.riskCategory ?? null,
      row.metadata_risk_type,
    );

    consentUpdates += db.prepare(`
      UPDATE consent_records
      SET risk_category = ?,
          risk_subtype = ?,
          subtype_confidence = ?,
          tool_domain = ?,
          operation_type = ?,
          target_type = ?,
          target_scope = ?,
          classification_confidence = ?
      WHERE id = ?
    `).run(
      nextRiskCategory,
      classification.riskSubtype,
      classification.subtypeConfidence,
      classification.toolDomain,
      classification.operationType,
      classification.targetType,
      classification.targetScope,
      classification.classificationConfidence,
      row.id,
    ).changes;
  }

  db.save();

  console.log(`Updated decision_events rows: ${eventUpdates}`);
  console.log(`Updated consent_records rows: ${consentUpdates}`);
}

await main();
