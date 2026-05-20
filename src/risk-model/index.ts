import nodePath from "path";
import os from "os";
import { getDb } from "../db/index.js";
import type { RiskSubtype, RiskType } from "../annotations/index.js";
import { inferRemoteConnectorRisk } from "../catalog/index.js";

export type ToolDomain =
  | "filesystem"
  | "network"
  | "shell"
  | "persistence"
  | "unknown";

export type OperationType =
  | "read"
  | "write"
  | "delete"
  | "execute"
  | "search"
  | "send"
  | "unknown";

export type TargetType =
  | "path"
  | "query"
  | "url"
  | "command"
  | "schedule"
  | "identifier"
  | "unknown";

export type TargetScope =
  | "inside_project"
  | "outside_project"
  | "local_store"
  | "remote_host"
  | "unknown";

export type ClassificationConfidence = "high" | "medium" | "low" | "none";

interface ToolAnnotationRow {
  argName: string;
  riskType: RiskType;
  confidence: ClassificationConfidence;
  riskSubtype: RiskSubtype | null;
  subtypeConfidence: ClassificationConfidence | null;
}

interface ToolMetadataRow {
  description: string | null;
  risk_subtype: string | null;
  risk_confidence: string | null;
}

export interface LayeredRiskClassification {
  toolDomain: ToolDomain;
  operationType: OperationType;
  targetType: TargetType;
  targetScope: TargetScope;
  classificationConfidence: ClassificationConfidence;
  riskSubtype: string | null;
  subtypeConfidence: string | null;
}

const CONFIDENCE_ORDER: Record<ClassificationConfidence, number> = {
  high: 4,
  medium: 3,
  low: 2,
  none: 1,
};

const PATH_SIGNALS = ["path", "file", "filepath", "directory", "dir", "folder", "vault", "note"];
const QUERY_SIGNALS = ["query", "search", "pattern", "term", "keyword", "text", "match"];
const URL_SIGNALS = ["url", "uri", "endpoint", "domain", "host"];
const COMMAND_SIGNALS = ["command", "cmd", "script", "shell", "bash"];
const SCHEDULE_SIGNALS = ["schedule", "cron", "interval"];
const IDENTIFIER_SIGNALS = ["id", "name", "key", "slug"];
const FILESYSTEM_TEXT_SIGNALS = ["note", "notes", "vault", "markdown", "file", "folder", "directory", "local"];
const NETWORK_TEXT_SIGNALS = [
  "http", "https", "api", "remote", "server", "domain", "url",
  "gmail", "email", "calendar", "notion", "slack", "github", "figma",
  "drive", "docs", "sheets", "jira", "confluence", "hubspot", "salesforce", "crm",
];
const SHELL_TEXT_SIGNALS = ["shell", "command", "bash", "script", "terminal"];
const PERSISTENCE_TEXT_SIGNALS = ["schedule", "cron", "timer", "launch agent", "launchd"];
const SEARCH_TEXT_SIGNALS = ["search", "find", "query", "match", "grep", "scan"];

function expandPath(p: string) {
  if (p.startsWith("~/")) return nodePath.join(os.homedir(), p.slice(2));
  return p;
}

function isStringRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function rankConfidence(value?: string | null): ClassificationConfidence {
  if (value === "high" || value === "medium" || value === "low" || value === "none") {
    return value;
  }
  return "none";
}

function riskTypeToToolDomain(riskType?: string | null): ToolDomain {
  switch (riskType) {
    case "filesystem_path":
      return "filesystem";
    case "network_target":
      return "network";
    case "shell_command":
      return "shell";
    case "persistence_schedule":
      return "persistence";
    default:
      return "unknown";
  }
}

function inferToolDomainFromText(toolName: string, description: string): ToolDomain {
  const haystack = `${toolName} ${description}`.toLowerCase();
  if (FILESYSTEM_TEXT_SIGNALS.some((signal) => haystack.includes(signal))) return "filesystem";
  if (NETWORK_TEXT_SIGNALS.some((signal) => haystack.includes(signal))) return "network";
  if (SHELL_TEXT_SIGNALS.some((signal) => haystack.includes(signal))) return "shell";
  if (PERSISTENCE_TEXT_SIGNALS.some((signal) => haystack.includes(signal))) return "persistence";
  return "unknown";
}

function inferOperationType(toolName: string, description: string, riskSubtype?: string | null): OperationType {
  if (riskSubtype === "write" || riskSubtype === "delete" || riskSubtype === "execute") {
    return riskSubtype;
  }
  if (riskSubtype === "network_send") return "send";

  const haystack = `${toolName} ${description}`.toLowerCase();
  if (SEARCH_TEXT_SIGNALS.some((signal) => haystack.includes(signal))) return "search";
  if (riskSubtype === "read") return "read";
  return "unknown";
}

function inferTargetType(
  toolArgs: Record<string, unknown>,
  annotations: ToolAnnotationRow[],
): TargetType {
  const argNames = Object.keys(toolArgs);
  const combinedNames = [
    ...argNames,
    ...annotations.map((annotation) => annotation.argName),
  ].map((name) => name.toLowerCase());

  if (combinedNames.some((name) => PATH_SIGNALS.some((signal) => name.includes(signal)))) return "path";
  if (combinedNames.some((name) => URL_SIGNALS.some((signal) => name.includes(signal)))) return "url";
  if (combinedNames.some((name) => COMMAND_SIGNALS.some((signal) => name.includes(signal)))) return "command";
  if (combinedNames.some((name) => SCHEDULE_SIGNALS.some((signal) => name.includes(signal)))) return "schedule";
  if (combinedNames.some((name) => QUERY_SIGNALS.some((signal) => name.includes(signal)))) return "query";
  if (combinedNames.some((name) => IDENTIFIER_SIGNALS.some((signal) => name.includes(signal)))) return "identifier";
  return "unknown";
}

function inferTargetScope(
  toolDomain: ToolDomain,
  targetType: TargetType,
  toolArgs: Record<string, unknown>,
): TargetScope {
  if (toolDomain === "network") return "remote_host";
  if (toolDomain === "filesystem" && targetType === "query") return "local_store";

  if (toolDomain === "filesystem" && targetType === "path") {
    const candidate = Object.values(toolArgs).find(
      (value): value is string => typeof value === "string" && value.trim().length > 0,
    );
    if (!candidate) return "unknown";

    const normalized = expandPath(candidate.trim());
    return normalized.startsWith(process.cwd()) ? "inside_project" : "outside_project";
  }

  return "unknown";
}

function chooseBestKnownAnnotation(annotations: ToolAnnotationRow[]) {
  return annotations
    .filter((annotation) => annotation.riskType !== "unknown")
    .sort((left, right) => CONFIDENCE_ORDER[right.confidence] - CONFIDENCE_ORDER[left.confidence])[0];
}

export function deriveLayeredRiskClassification(params: {
  serverId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  riskCategory?: string | null;
  riskSubtype?: string | null;
  subtypeConfidence?: string | null;
}): LayeredRiskClassification {
  const db = getDb();
  const annotations = db
    .prepare(
      `SELECT argument_name as argName, risk_type as riskType, confidence, risk_subtype as riskSubtype, subtype_confidence as subtypeConfidence
       FROM tool_annotations
       WHERE server_id = ? AND tool_name = ?`,
    )
    .all(params.serverId, params.toolName) as unknown as ToolAnnotationRow[];

  const metadata = db
    .prepare(
      `SELECT description, risk_subtype, risk_confidence
       FROM tool_metadata
       WHERE tool_name = ?
       LIMIT 1`,
    )
    .get(params.toolName) as ToolMetadataRow | undefined;

  const presentAnnotations = annotations.filter(
    (annotation) =>
      annotation.argName !== "__no_args__" &&
      Object.prototype.hasOwnProperty.call(params.toolArgs, annotation.argName),
  );
  const bestPresent = chooseBestKnownAnnotation(presentAnnotations);
  const bestKnown = chooseBestKnownAnnotation(annotations);

  const rawDomain = riskTypeToToolDomain(params.riskCategory);
  const bestKnownDomain = riskTypeToToolDomain(bestPresent?.riskType ?? bestKnown?.riskType);
  const description = metadata?.description ?? "";
  const toolDomain =
    rawDomain !== "unknown"
      ? rawDomain
      : bestKnownDomain !== "unknown"
        ? bestKnownDomain
        : inferToolDomainFromText(params.toolName, description);

  const riskSubtype =
    params.riskSubtype ??
    presentAnnotations.find((annotation) => annotation.riskSubtype && annotation.riskSubtype !== "unknown")?.riskSubtype ??
    annotations.find((annotation) => annotation.riskSubtype && annotation.riskSubtype !== "unknown")?.riskSubtype ??
    metadata?.risk_subtype ??
    null;

  const subtypeConfidence =
    params.subtypeConfidence ??
    presentAnnotations.find((annotation) => annotation.subtypeConfidence)?.subtypeConfidence ??
    annotations.find((annotation) => annotation.subtypeConfidence)?.subtypeConfidence ??
    metadata?.risk_confidence ??
    null;

  const operationType = inferOperationType(params.toolName, description, riskSubtype);
  const targetType = inferTargetType(params.toolArgs, presentAnnotations);
  const targetScope = inferTargetScope(toolDomain, targetType, params.toolArgs);

  const confidence =
    bestPresent?.confidence ??
    bestKnown?.confidence ??
    (toolDomain !== "unknown" || operationType !== "unknown" ? "medium" : "low");

  return {
    toolDomain,
    operationType,
    targetType,
    targetScope,
    classificationConfidence: rankConfidence(confidence),
    riskSubtype,
    subtypeConfidence,
  };
}

function parseToolArgs(raw?: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return isStringRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function effectiveRiskCategory(
  rawRiskCategory: string | null | undefined,
  classification: LayeredRiskClassification,
) {
  if (rawRiskCategory && rawRiskCategory !== "unknown") return rawRiskCategory;
  if (classification.toolDomain === "filesystem") return "filesystem_path";
  if (classification.toolDomain === "network") return "network_target";
  if (classification.toolDomain === "shell") return "shell_command";
  if (classification.toolDomain === "persistence") return "persistence_schedule";
  return rawRiskCategory ?? "unknown";
}

function effectivePolicyRule(
  rawRuleTriggered: string | null | undefined,
  classification: LayeredRiskClassification,
) {
  if (classification.toolDomain === "filesystem" && classification.operationType === "search" && classification.targetType === "query") {
    return {
      ruleTriggered: "filesystem_search_require_consent",
      reason: "Searching local content requires your approval",
    };
  }
  if (classification.toolDomain === "filesystem") {
    return {
      ruleTriggered: "filesystem_require_consent",
      reason: "Accessing local content requires your approval",
    };
  }
  return {
    ruleTriggered: rawRuleTriggered ?? "unknown_argument_flagged",
    reason: "This action needs your review",
  };
}

export function backfillLayeredRiskFields(limit = 1000): number {
  const db = getDb();
  let changes = 0;

  const eventRows = db
    .prepare(
       `SELECT id, server_id, tool_name, tool_args_json, risk_category, risk_subtype, subtype_confidence
       , policy_rule_triggered
       FROM decision_events
       WHERE server_id IS NOT NULL
         AND (
           tool_domain IS NULL OR operation_type IS NULL OR target_type IS NULL OR target_scope IS NULL
           OR classification_confidence IS NULL OR risk_category = 'unknown' OR policy_rule_triggered = 'unknown_argument_flagged'
         )
       ORDER BY timestamp DESC
       LIMIT ?`,
    )
    .all(limit) as Array<Record<string, unknown>>;

  for (const row of eventRows) {
    const classification = deriveLayeredRiskClassification({
      serverId: String(row.server_id),
      toolName: String(row.tool_name),
      toolArgs: parseToolArgs(typeof row.tool_args_json === "string" ? row.tool_args_json : null),
      riskCategory: typeof row.risk_category === "string" ? row.risk_category : null,
      riskSubtype: typeof row.risk_subtype === "string" ? row.risk_subtype : null,
      subtypeConfidence: typeof row.subtype_confidence === "string" ? row.subtype_confidence : null,
    });
    const nextRiskCategory = effectiveRiskCategory(
      typeof row.risk_category === "string" ? row.risk_category : null,
      classification,
    );
    const nextPolicy = effectivePolicyRule(
      typeof row.policy_rule_triggered === "string" ? row.policy_rule_triggered : null,
      classification,
    );

    changes += db
      .prepare(
        `UPDATE decision_events
         SET risk_category = ?, policy_rule_triggered = ?,
             tool_domain = ?, operation_type = ?, target_type = ?, target_scope = ?, classification_confidence = ?,
             risk_subtype = COALESCE(risk_subtype, ?), subtype_confidence = COALESCE(subtype_confidence, ?)
         WHERE id = ?`,
      )
      .run(
        nextRiskCategory,
        nextPolicy.ruleTriggered,
        classification.toolDomain,
        classification.operationType,
        classification.targetType,
        classification.targetScope,
        classification.classificationConfidence,
        classification.riskSubtype,
        classification.subtypeConfidence,
        row.id,
      ).changes;
  }

  const consentRows = db
    .prepare(
       `SELECT id, server_id, tool_name, execution_summary, risk_category, risk_subtype, subtype_confidence
       FROM consent_records
       WHERE server_id IS NOT NULL
         AND (
           tool_domain IS NULL OR operation_type IS NULL OR target_type IS NULL OR target_scope IS NULL
           OR classification_confidence IS NULL OR risk_category = 'unknown'
         )
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(limit) as Array<Record<string, unknown>>;

  for (const row of consentRows) {
    const classification = deriveLayeredRiskClassification({
      serverId: String(row.server_id),
      toolName: String(row.tool_name),
      toolArgs: parseToolArgs(typeof row.execution_summary === "string" ? row.execution_summary : null),
      riskCategory: typeof row.risk_category === "string" ? row.risk_category : null,
      riskSubtype: typeof row.risk_subtype === "string" ? row.risk_subtype : null,
      subtypeConfidence: typeof row.subtype_confidence === "string" ? row.subtype_confidence : null,
    });
    const nextRiskCategory = effectiveRiskCategory(
      typeof row.risk_category === "string" ? row.risk_category : null,
      classification,
    );

    changes += db
      .prepare(
        `UPDATE consent_records
         SET risk_category = ?, tool_domain = ?, operation_type = ?, target_type = ?, target_scope = ?, classification_confidence = ?,
             risk_subtype = COALESCE(risk_subtype, ?), subtype_confidence = COALESCE(subtype_confidence, ?)
         WHERE id = ?`,
      )
      .run(
        nextRiskCategory,
        classification.toolDomain,
        classification.operationType,
        classification.targetType,
        classification.targetScope,
        classification.classificationConfidence,
        classification.riskSubtype,
        classification.subtypeConfidence,
        row.id,
      ).changes;
  }

  changes += db.prepare(
    `UPDATE decision_event_rules
     SET risk_category = CASE
         WHEN decision_event_id IN (
           SELECT id FROM decision_events WHERE tool_domain = 'filesystem'
         ) THEN 'filesystem_path'
         ELSE risk_category
       END,
       rule_triggered = CASE
         WHEN decision_event_id IN (
           SELECT id FROM decision_events
           WHERE tool_domain = 'filesystem' AND operation_type = 'search' AND target_type = 'query'
         ) THEN 'filesystem_search_require_consent'
         WHEN decision_event_id IN (
           SELECT id FROM decision_events WHERE tool_domain = 'filesystem'
         ) THEN 'filesystem_require_consent'
         ELSE rule_triggered
       END,
       reason = CASE
         WHEN decision_event_id IN (
           SELECT id FROM decision_events
           WHERE tool_domain = 'filesystem' AND operation_type = 'search' AND target_type = 'query'
         ) THEN 'Searching local content requires your approval'
         WHEN decision_event_id IN (
           SELECT id FROM decision_events WHERE tool_domain = 'filesystem'
         ) THEN 'Accessing local content requires your approval'
         ELSE reason
       END
     WHERE decision_event_id IN (
       SELECT id FROM decision_events WHERE tool_domain = 'filesystem'
     )`
  ).run().changes;

  changes += db.prepare(
    `UPDATE decision_events
     SET consent_id = (
       SELECT cr.id
       FROM consent_records cr
       WHERE cr.session_id = decision_events.session_id
         AND cr.tool_name = decision_events.tool_name
         AND cr.created_at >= decision_events.timestamp
       ORDER BY cr.created_at ASC
       LIMIT 1
     )
     WHERE consent_id IS NULL
       AND decision IN ('require_consent', 'pending')
       AND EXISTS (
         SELECT 1
         FROM consent_records cr
         WHERE cr.session_id = decision_events.session_id
           AND cr.tool_name = decision_events.tool_name
           AND cr.created_at >= decision_events.timestamp
       )`
  ).run().changes;

  // Sweep remote connector events still sitting at 'unknown' — apply verb-prefix inference.
  // These are events recorded before inferRemoteConnectorRisk was added to the hook handler.
  const remoteUnknown = db.prepare(
    `SELECT id, tool_name FROM decision_events
     WHERE surface_kind = 'remote_connector' AND (risk_category IS NULL OR risk_category = 'unknown')
     LIMIT ?`
  ).all(limit) as Array<{ id: string; tool_name: string }>;

  for (const row of remoteUnknown) {
    const inferred = inferRemoteConnectorRisk(row.tool_name);
    if (!inferred) continue;

    const opType =
      inferred.riskSubtype === "read" ? "read"
      : inferred.riskSubtype === "write" ? "write"
      : inferred.riskSubtype === "delete" ? "delete"
      : inferred.riskSubtype === "network_send" ? "send"
      : "execute";

    changes += db.prepare(
      `UPDATE decision_events
       SET risk_category = ?,
           tool_domain = 'network',
           operation_type = COALESCE(NULLIF(operation_type, 'unknown'), ?),
           classification_confidence = COALESCE(NULLIF(classification_confidence, 'none'), 'medium'),
           risk_subtype = COALESCE(NULLIF(risk_subtype, 'unknown'), ?)
       WHERE id = ?`
    ).run(inferred.riskType, opType, inferred.riskSubtype, row.id).changes;
  }

  // Same sweep for consent_records
  const remoteUnknownConsent = db.prepare(
    `SELECT id, tool_name FROM consent_records
     WHERE surface_kind = 'remote_connector' AND (risk_category IS NULL OR risk_category = 'unknown')
     LIMIT ?`
  ).all(limit) as Array<{ id: string; tool_name: string }>;

  for (const row of remoteUnknownConsent) {
    const inferred = inferRemoteConnectorRisk(row.tool_name);
    if (!inferred) continue;

    const opType =
      inferred.riskSubtype === "read" ? "read"
      : inferred.riskSubtype === "write" ? "write"
      : inferred.riskSubtype === "delete" ? "delete"
      : inferred.riskSubtype === "network_send" ? "send"
      : "execute";

    changes += db.prepare(
      `UPDATE consent_records
       SET risk_category = ?,
           tool_domain = 'network',
           operation_type = COALESCE(NULLIF(operation_type, 'unknown'), ?),
           classification_confidence = COALESCE(NULLIF(classification_confidence, 'none'), 'medium'),
           risk_subtype = COALESCE(NULLIF(risk_subtype, 'unknown'), ?)
       WHERE id = ?`
    ).run(inferred.riskType, opType, inferred.riskSubtype, row.id).changes;
  }

  return changes;
}
