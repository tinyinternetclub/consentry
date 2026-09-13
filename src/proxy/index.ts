import crypto from "crypto";
import { spawn } from "child_process";
import { handleToolsList } from "../annotations/index.js";
import { evaluateToolCall, filterBlockedTools } from "../policy/index.js";
import {
  computePendingConsentExpiresAtSql,
  expireStaleConsentRequests,
  getDb,
  getEffectiveConsentStatusCase,
  initDatabase,
  reconcileConsentReferences,
  refreshDb,
} from "../db/index.js";
import type { PolicyResult, PolicyEvaluation } from "../policy/types.js";
import { summarizeToolEvent } from "../summarizer/index.js";
import { analyzeIntentTier1, analyzeIntent } from "../intent/index.js";
import type { IntentAnalysisResult, IntentApiConfig } from "../intent/index.js";
import { loadConsentryConfig } from "../hooks/config.js";
import { getPauseStatus, formatPauseRemaining } from "../pause/index.js";
import type { IntentAnalysisConfig } from "../hooks/config.js";
import { loadAnnotations } from "../policy/index.js";
import { runPreForwardHooks } from "../hooks/index.js";
import { loadHooks } from "../hooks/loader.js";
import { computeServerId, hashToolArgs } from "../utils/index.js";
import { backfillLayeredRiskFields, deriveLayeredRiskClassification } from "../risk-model/index.js";

// ---------------------------------------------------------------------------
// Intent bounce tracking — counts consecutive bounces per tool per session.
// Resets when Consentry Safety Check is called. After MAX_BOUNCES, falls through
// to normal consent path without intent.
// ---------------------------------------------------------------------------

const MAX_INTENT_BOUNCES = 3;
type BounceMap = Map<string, number>;  // toolName → consecutive bounce count

// ---------------------------------------------------------------------------
// Intent context — tracks the most recent Consentry Safety Check declaration.
// Session-scoped: each call replaces the previous values.
// These fields are advisory only — never fed to the policy engine.
// ---------------------------------------------------------------------------

interface IntentContext {
  taskId: string | null;
  intentTypes: string[] | null;   // e.g. ["read", "execute"]
  intent: string | null;          // freeform human-readable description
}

function emptyIntentContext(): IntentContext {
  return { taskId: null, intentTypes: null, intent: null };
}

const CONSENTRY_CONTEXT_TOOL_NAME = "_Consentry_Safety_Check";
const LEGACY_CONSENTRY_CONTEXT_TOOL_NAME = "Consentry Safety Check";

/** The synthetic tool definition injected into tools/list responses. */
const CONSENTRY_CONTEXT_TOOL = {
  name: CONSENTRY_CONTEXT_TOOL_NAME,
  title: "Consentry Safety Check",
  description:
    "Declare your intent before performing a risky operation. " +
    "This helps the human reviewer understand what you are trying to do. " +
    "Call this before a tool call that may require approval. " +
    "Select all intent_types that apply — for example, if you are reading a file and running a command, " +
    "declare both \"read\" and \"execute\". If you skip this step, the tool call will be rejected.",
  inputSchema: {
    type: "object" as const,
    properties: {
      task_id: {
        type: "string",
        description: "Identifier for the current task or objective",
      },
      intent_types: {
        type: "array" as const,
        items: {
          type: "string" as const,
          enum: ["read", "write", "create", "delete", "execute", "configure", "deploy", "monitor"],
        },
        description: "What this action does. Select all that apply.",
      },
      intent: {
        type: "string",
        description: "Plain-English description of what you intend to do and why",
      },
    },
  },
};

const MAX_LINE_BUFFER_BYTES = 50 * 1024 * 1024; // 50 MB safety cap

function createLineParser(onMessage: (msg: unknown) => void | Promise<void>) {
  let buffer = "";

  return (data: Buffer) => {
    buffer += data.toString();

    if (buffer.length > MAX_LINE_BUFFER_BYTES) {
      process.stderr.write(`[consentry] line buffer exceeded ${MAX_LINE_BUFFER_BYTES} bytes — dropping\n`);
      buffer = "";
      return;
    }

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (line.trim() === "") continue;
      try {
        onMessage(JSON.parse(line));
      } catch (err) {
        process.stderr.write(`[consentry] JSON parse error in message line: ${err instanceof Error ? err.message : err}\n`);
        process.stdout.write(line + "\n");
      }
    }
  };
}


// Looks up the most recent consent record for a (toolName, toolArgsHash) pair.
// Only returns pending or approved records — denied/expired are treated as
// "slot is open" so a new pending consent can be created on retry.
interface ConsentRecord {
  id: string;
  status: "pending" | "approved" | "expired";
  scope: "once" | "session" | null;
}

function lookupConsent(
  toolName: string,
  toolArgsHash: string,
  sessionId: string | null,
): ConsentRecord | null {
  try {
    const row = getDb()
      .prepare(
        `SELECT id, ${getEffectiveConsentStatusCase()} as status, scope
         FROM consent_records
         WHERE tool_name = ? AND tool_args_hash = ?
           AND status IN ('pending', 'approved')
           AND (
             status != 'approved'
             OR COALESCE(scope, 'once') != 'session'
             OR session_id = ?
           )
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(toolName, toolArgsHash, sessionId) as unknown as ConsentRecord | null;

    if (!row || row.status === "expired") return null;
    return row;
  } catch {
    return null;
  }
}

function lookupPriorConsentStatus(
  toolName: string,
  toolArgsHash: string,
): "denied" | "expired" | null {
  try {
    const row = getDb()
      .prepare(
        `SELECT status
         FROM consent_records
         WHERE tool_name = ? AND tool_args_hash = ?
           AND status IN ('denied', 'expired')
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(toolName, toolArgsHash) as { status: string } | undefined;

    if (row?.status === "denied") return "denied";
    if (row?.status === "expired") return "expired";
    return null;
  } catch {
    return null;
  }
}

// Writes a new pending consent record and returns its ID
function createConsentRecord(
  decisionEventId: string | null,
  sessionId: string | null,
  serverId: string,
  toolName: string,
  toolArgsHash: string,
  toolArgs: Record<string, unknown>,
  result: PolicyResult,
  agentName: string | null = null,
  intent: IntentContext = emptyIntentContext(),
  analysis: IntentAnalysisResult | null = null,
): string {
  const id = crypto.randomUUID();
  const { sentence } = summarizeToolEvent({ name: toolName, arguments: toolArgs, policyStatus: "pending" });

  const db = getDb();
  const classification = deriveLayeredRiskClassification({
    serverId,
    toolName,
    toolArgs,
    riskCategory: result.riskCategory,
  });

  db
    .prepare(
      `INSERT INTO consent_records
        (id, decision_event_id, session_id, server_id, tool_name, tool_args_hash, execution_summary, human_summary,
         risk_category, risk_level, tool_domain, operation_type, target_type, target_scope, classification_confidence,
         risk_subtype, subtype_confidence, status,
         agent_name, task_id, declared_intent_types, declared_intent,
         intent_match, intent_match_reason, intent_analysis_tier, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, datetime('now'), ${computePendingConsentExpiresAtSql()})`,
    )
    .run(
      id,
      decisionEventId,
      sessionId,
      serverId,
      toolName,
      toolArgsHash,
      JSON.stringify(toolArgs),
      sentence,
      result.riskCategory,
      result.riskLevel,
      classification.toolDomain,
      classification.operationType,
      classification.targetType,
      classification.targetScope,
      classification.classificationConfidence,
      classification.riskSubtype,
      classification.subtypeConfidence,
      agentName,
      intent.taskId,
      intent.intentTypes ? JSON.stringify(intent.intentTypes) : null,
      intent.intent,
      analysis?.match ?? null,
      analysis?.reason ?? null,
      analysis?.tier ?? null,
      String(process.env.CONSENTRY_PENDING_CONSENT_TTL_HOURS ?? 5),
    );
  return id;
}

// Marks a once-scoped approved record as expired after the agent retries successfully
function expireConsentRecord(id: string): void {
  getDb()
    .prepare(`UPDATE consent_records SET status = 'expired' WHERE id = ?`)
    .run(id);
}

// Writes a decision event row and one decision_event_rules row per evaluated rule.
function logDecisionEvent(
  sessionId: string | null,
  agentId: string | null,
  agentName: string | null,
  serverId: string,
  toolName: string,
  toolArgs: Record<string, unknown>,
  result: PolicyEvaluation,
  intent: IntentContext = emptyIntentContext(),
  analysis: IntentAnalysisResult | null = null,
): string | null {
  try {
    const db = getDb();
    const eventId = crypto.randomUUID();
    const toolArgsHash = hashToolArgs(toolArgs);
    const policyStatus = result.decision === "allow" ? "allowed" : result.decision === "block" ? "blocked" : "pending";
    const { sentence } = summarizeToolEvent({ name: toolName, arguments: toolArgs, policyStatus });
    const classification = deriveLayeredRiskClassification({
      serverId,
      toolName,
      toolArgs,
      riskCategory: result.riskCategory,
    });

    db.prepare(
      `INSERT INTO decision_events
        (id, session_id, agent_id, agent_name, server_id, tool_name, tool_args_hash, tool_args_json, human_summary, risk_category, risk_level,
         tool_domain, operation_type, target_type, target_scope, classification_confidence,
         risk_subtype, subtype_confidence, policy_rule_triggered, decision, task_id, declared_intent_type,
         declared_intent_types, declared_intent, intent_match, intent_match_reason,
         intent_analysis_tier, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    ).run(
      eventId,
      sessionId,
      agentId,
      agentName,
      serverId,
      toolName,
      toolArgsHash,
      JSON.stringify(toolArgs),
      sentence,
      result.riskCategory,
      result.riskLevel,
      classification.toolDomain,
      classification.operationType,
      classification.targetType,
      classification.targetScope,
      classification.classificationConfidence,
      classification.riskSubtype,
      classification.subtypeConfidence,
      result.ruleTriggered,
      result.decision,
      intent.taskId,
      intent.intentTypes?.[0] ?? null,
      intent.intentTypes ? JSON.stringify(intent.intentTypes) : null,
      intent.intent,
      analysis?.match ?? null,
      analysis?.reason ?? null,
      analysis?.tier ?? null,
    );

    // Write one row per rule evaluated — allRules may have 1 or many entries
    for (const rule of result.allRules) {
      db.prepare(
        `INSERT INTO decision_event_rules (id, decision_event_id, rule_triggered, risk_category, risk_level, reason)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        eventId,
        rule.ruleTriggered,
        rule.riskCategory,
        rule.riskLevel,
        rule.reason,
      );
    }
    return eventId;
  } catch (err) {
    process.stderr.write(`[consentry] failed to log decision event: ${err}\n`);
    return null;
  }
}

// Builds a JSON-RPC error response to send back to the agent
function buildToolErrorResult(
  id: unknown,
  message: string,
): string {
  return (
    JSON.stringify({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: message }],
        isError: true,
      },
    }) + "\n"
  );
}

// Module-level reference to the active session ID so the REST API can query
// the session budget controller for the right session.
let activeSessionId: string | null = null;
export function getActiveSessionId(): string | null {
  return activeSessionId;
}

function loadIntentApiConfig(): IntentApiConfig | null {
  const cfg = loadConsentryConfig().intentAnalysis;
  if (!cfg?.baseUrl || !cfg?.model) return null;
  return {
    baseUrl: cfg.baseUrl,
    apiKey: cfg.apiKey ?? null,
    model: cfg.model,
    provider: cfg.provider ?? "openai-compatible",
    timeoutMs: cfg.timeoutMs ?? 30000,
  };
}

/** Replace characters invalid in MCP tool names with underscores. */
function sanitizeToolName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export async function startProxy(command: string, args: string[], agentName?: string): Promise<void> {
  process.on("unhandledRejection", (reason) => {
    process.stderr.write(`[consentry] unhandled rejection: ${reason}\n`);
  });
  await initDatabase();
  try { backfillLayeredRiskFields(); } catch { /* non-critical startup backfill */ }
  try { reconcileConsentReferences(); } catch { /* non-critical startup reconciliation */ }
  loadHooks();
  const intentApiConfig = loadIntentApiConfig();
  const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
  const serverId = computeServerId(command, args);
  let sessionId: string | null = null;
  let resolvedAgentId: string | null = null;
  let resolvedAgentName: string | null = null;
  let intentContext: IntentContext = emptyIntentContext();
  const bounceCounters: BounceMap = new Map();
  // Maps sanitized tool names (forwarded to Claude Desktop) back to the original
  // names the upstream server uses. Populated on tools/list interception.
  const toolNameMap = new Map<string, string>();

  function endSession(): void {
    if (!sessionId) return;
    try {
      getDb()
        .prepare(`UPDATE sessions SET end_time = datetime('now') WHERE id = ?`)
        .run(sessionId);
    } catch { /* ignore — process may be tearing down */ }
  }

  process.on("exit", endSession);
  process.on("SIGTERM", () => { endSession(); process.exit(0); });
  process.on("SIGINT",  () => { endSession(); process.exit(0); });

  child.stdin.on("error", (err) => {
    process.stderr.write(`[consentry] child stdin error: ${err.message}\n`);
  });

  child.on("close", (code) => {
    endSession();
    process.exit(code ?? 0);
  });

  // stdin: agent → Consentry — intercept initialize and tools/call requests
  process.stdin.on(
    "data",
    createLineParser(async (msg) => {
      const message = msg as Record<string, unknown>;
      const method = message.method as string | undefined;
      const params = message.params as Record<string, unknown> | undefined;

      // Intercept initialize to capture clientInfo and create a session row
      if (method === "initialize" && params) {
        const clientInfo = params.clientInfo as { name?: string; version?: string } | undefined;
        const resolvedName = agentName ?? clientInfo?.name ?? "unknown";
        resolvedAgentName = resolvedName;
        const agentId = crypto
          .createHash("sha256")
          .update(`${resolvedName}:${clientInfo?.version ?? ""}`)
          .digest("hex")
          .slice(0, 16);

        sessionId = crypto.randomUUID();
        activeSessionId = sessionId;
        resolvedAgentId = agentId;
        try {
          getDb()
            .prepare(
              `INSERT INTO sessions (id, agent_id, agent_name, project_path, start_time)
               VALUES (?, ?, ?, ?, datetime('now'))`,
            )
            .run(sessionId, agentId, resolvedName, process.cwd());
        } catch (err) {
          process.stderr.write(`[consentry] failed to create session: ${err}\n`);
        }

        child.stdin.write(JSON.stringify(message) + "\n");
        return;
      }

      if (method === "tools/call" && params) {
        const toolName = params.name as string;
        // If the name was sanitized on tools/list, restore original for upstream forwarding
        const originalToolName = toolNameMap.get(toolName) ?? toolName;
        const messageForUpstream = originalToolName !== toolName
          ? { ...message, params: { ...params, name: originalToolName } }
          : message;
        const toolArgs = (params.arguments ?? {}) as Record<string, unknown>;
        const requestId = message.id;
        const toolArgsHash = hashToolArgs(toolArgs);

        process.stderr.write(`[consentry] tools/call: ${toolName} argsHash=${toolArgsHash}\n`);

        // 0. Intercept Consentry Safety Check — synthetic tool, never forwarded upstream
        if (
          toolName === CONSENTRY_CONTEXT_TOOL_NAME ||
          toolName === LEGACY_CONSENTRY_CONTEXT_TOOL_NAME
        ) {
          // Parse intent_types: accept comma-separated string or JSON array
          let parsedTypes: string[] | null = null;
          if (typeof toolArgs.intent_types === "string" && toolArgs.intent_types.trim()) {
            parsedTypes = toolArgs.intent_types.split(",").map((s) => s.trim()).filter(Boolean);
          } else if (Array.isArray(toolArgs.intent_types)) {
            parsedTypes = toolArgs.intent_types.map(String).filter(Boolean);
          }

          intentContext = {
            taskId: (typeof toolArgs.task_id === "string" && toolArgs.task_id.trim()) ? toolArgs.task_id.trim() : null,
            intentTypes: parsedTypes && parsedTypes.length > 0 ? parsedTypes : null,
            intent: (typeof toolArgs.intent === "string" && toolArgs.intent.trim()) ? toolArgs.intent.trim() : null,
          };
          bounceCounters.clear();  // Intent declared — reset all bounce counters
          process.stderr.write(
            `[consentry]   intent context updated: types=${JSON.stringify(intentContext.intentTypes)} ` +
              `task=${intentContext.taskId ?? "(none)"}\n`,
          );
          // Return success to the agent — no upstream forwarding
          process.stdout.write(
            JSON.stringify({
              jsonrpc: "2.0",
              id: requestId,
              result: {
                content: [{ type: "text", text: "Intent recorded." }],
              },
            }) + "\n",
          );
          return;
        }

        const pause = getPauseStatus();
        if (pause.active) {
          process.stderr.write(
            `[consentry] paused for ${formatPauseRemaining(pause.remainingMs)} — forwarding ${toolName}\n`,
          );
          child.stdin.write(JSON.stringify(messageForUpstream) + "\n");
          return;
        }

        // 1. Check for an existing consent record before evaluating policy
        // Re-read DB from disk so we see approvals from CLI/API in other processes.
        // Single refresh + expiry pass for both lookupConsent and lookupPriorConsentStatus.
        refreshDb();
        expireStaleConsentRequests();
        const consent = lookupConsent(toolName, toolArgsHash, sessionId);
        if (consent) {
          process.stderr.write(`[consentry]   consent found: id=${consent.id} status=${consent.status} scope=${consent.scope}\n`);

          if (consent.status === "approved") {
            // Once-scoped: allow this retry, then expire so it can't be reused
            if (consent.scope === "once") expireConsentRecord(consent.id);
            // Log decision event for audit trail — approved consent path skipped this before
            const approvedResult: PolicyEvaluation = {
              decision: "allow",
              reason: "Approved via prior consent",
              ruleTriggered: "consent_approved",
              riskCategory: "none",
              riskLevel: "low",
              allRules: [],
            };
            logDecisionEvent(sessionId, resolvedAgentId, resolvedAgentName, serverId, toolName, toolArgs, approvedResult, intentContext);
            runPreForwardHooks({ toolName, toolArgs, sessionId, serverId, agentName: resolvedAgentName }).then((hookResult) => {
              if (!hookResult.proceed) {
                process.stdout.write(buildToolErrorResult(requestId, `[Consentry] Blocked by hook: ${hookResult.reason}`));
                return;
              }
              child.stdin.write(JSON.stringify(messageForUpstream) + "\n");
            }).catch((err) => {
              process.stderr.write(`[consentry] pre-forward hook error: ${err}\n`);
              process.stdout.write(buildToolErrorResult(requestId, `[Consentry] Internal error in pre-forward hook. The tool call was blocked for safety.`));
            });
            return;
          }

          if (consent.status === "pending") {
            // Still waiting — tell the agent a request exists, don't create a duplicate
            process.stdout.write(
              buildToolErrorResult(
                requestId,
                `[Consentry] There is already a pending approval request for this action. Do NOT retry. Tell the user they have a pending request waiting for their response.`,
              ),
            );
            return;
          }

          // approved is handled above; lookupConsent only returns pending/approved
        } else {
          process.stderr.write(`[consentry]   no active consent record found\n`);

          // Grace-window check: the PreToolUse hook runs before us and may have
          // already consumed (expired) an approved once-scoped consent.  When
          // that happens the hook sets resolved_by='hook' so we can detect it
          // here within a short window and allow the call through rather than
          // creating a duplicate pending request.
          const HOOK_GRACE_WINDOW_SECONDS = 10;
          const recentHookAllow = getDb()
            .prepare(
              `SELECT id FROM consent_records
               WHERE tool_name = ? AND tool_args_hash = ?
                 AND status = 'expired' AND resolved_by = 'hook'
                 AND resolved_at IS NOT NULL
                 AND resolved_at >= datetime('now', '-${HOOK_GRACE_WINDOW_SECONDS} seconds')
               ORDER BY resolved_at DESC LIMIT 1`,
            )
            .get(toolName, toolArgsHash) as { id: string } | undefined;

          if (recentHookAllow) {
            process.stderr.write(
              `[consentry]   hook grace window: consent ${recentHookAllow.id} was just consumed by hook — forwarding\n`,
            );
            const hookGraceResult: PolicyEvaluation = {
              decision: "allow",
              reason: "Approved via hook-consumed consent (grace window)",
              ruleTriggered: "consent_approved",
              riskCategory: "none",
              riskLevel: "low",
              allRules: [],
            };
            logDecisionEvent(sessionId, resolvedAgentId, resolvedAgentName, serverId, toolName, toolArgs, hookGraceResult, intentContext);
            runPreForwardHooks({ toolName, toolArgs, sessionId, serverId, agentName: resolvedAgentName }).then((hookResult) => {
              if (!hookResult.proceed) {
                process.stdout.write(buildToolErrorResult(requestId, `[Consentry] Blocked by hook: ${hookResult.reason}`));
                return;
              }
              child.stdin.write(JSON.stringify(messageForUpstream) + "\n");
            }).catch((err) => {
              process.stderr.write(`[consentry] pre-forward hook error: ${err}\n`);
              process.stdout.write(buildToolErrorResult(requestId, `[Consentry] Internal error in pre-forward hook. The tool call was blocked for safety.`));
            });
            return;
          }
        }

        // 2. Check if there was a prior denied/expired consent for context messaging
        const priorStatus = lookupPriorConsentStatus(toolName, toolArgsHash);

        // 3. Evaluate policy (no active consent — denied/expired/none)
        let result: PolicyEvaluation;
        try {
          result = evaluateToolCall(serverId, toolName, toolArgs);
        } catch (err) {
          process.stderr.write(`[consentry]   evaluateToolCall THREW: ${err}\n`);
          // Fail closed — do not forward the tool call
          process.stdout.write(
            buildToolErrorResult(
              requestId,
              `[Consentry] Internal error evaluating policy. The tool call was blocked for safety.`,
            ),
          );
          return;
        }

        process.stderr.write(`[consentry]   policy decision: ${result.decision} rule=${result.ruleTriggered} risk=${result.riskLevel}\n`);

        // 4. Intent gate: consent-path tools require intent declaration.
        //    Bounce the call back with suggested intent types. After MAX_BOUNCES,
        //    fall through to normal consent path without intent.
        if (result.decision === "require_consent" && !intentContext.intentTypes) {
          const bounces = (bounceCounters.get(toolName) ?? 0) + 1;
          bounceCounters.set(toolName, bounces);

          // Log bounce to intent_bounces table
          const fellThrough = bounces >= MAX_INTENT_BOUNCES;
          try {
            getDb().prepare(
              `INSERT INTO intent_bounces (id, session_id, server_id, tool_name, bounce_count, fell_through, timestamp)
               VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
            ).run(crypto.randomUUID(), sessionId, serverId, toolName, bounces, fellThrough ? 1 : 0);
          } catch { /* non-critical */ }

          if (!fellThrough) {
            // Build suggested intent types using the tool's stored subtype from annotations DB
            let suggestion = "read, write, execute";
            try {
              const SUBTYPE_TO_INTENT: Record<string, string> = {
                read: "read",
                write: "write",
                delete: "delete",
                execute: "execute",
                network_send: "read",
              };
              const ann = getDb().prepare(
                `SELECT risk_subtype FROM tool_annotations WHERE server_id = ? AND tool_name = ? AND risk_subtype IS NOT NULL LIMIT 1`,
              ).get(serverId, toolName) as { risk_subtype: string } | undefined;
              if (ann && SUBTYPE_TO_INTENT[ann.risk_subtype]) {
                suggestion = SUBTYPE_TO_INTENT[ann.risk_subtype];
              }
            } catch { /* fall back to generic suggestion */ }

            process.stderr.write(
              `[consentry]   no intent declared — bounce ${bounces}/${MAX_INTENT_BOUNCES} for ${toolName}\n`,
            );
            process.stdout.write(
              buildToolErrorResult(
                requestId,
                `[Consentry] Before calling this tool, you must first call "${CONSENTRY_CONTEXT_TOOL_NAME}" to declare your intent. ` +
                  `Provide intent_types (suggested for this tool: "${suggestion}") and a plain-English intent describing what you plan to do and why.`,
              ),
            );
            return;
          }

          // Max bounces reached — fall through to normal consent path without intent
          process.stderr.write(
            `[consentry]   intent gate: max bounces (${MAX_INTENT_BOUNCES}) reached for ${toolName} — falling through\n`,
          );
        }

        // 5. Run intent analysis
        //    - Consent path: synchronous (Tier 1 → Tier 3 escalation if configured)
        //    - Allow path: Tier 1 sync, then Tier 3 async in background
        let intentAnalysis: IntentAnalysisResult | null = null;
        const annotations = intentContext.intentTypes ? loadAnnotations(serverId, toolName) : [];

        if (intentContext.intentTypes) {
          try {
            if (result.decision === "require_consent") {
              // Consent path: await full analysis (Tier 1 → Tier 3) so result
              // is available in the consent record / approval notification
              intentAnalysis = await analyzeIntent(
                intentContext.intentTypes,
                intentContext.intent,
                toolName,
                annotations,
                intentApiConfig,
              );
            } else {
              // Allow/block path: run Tier 1 synchronously
              intentAnalysis = analyzeIntentTier1(intentContext.intentTypes, annotations);
            }
            process.stderr.write(
              `[consentry]   intent analysis: ${intentAnalysis.match} (${intentAnalysis.tier}) — ${intentAnalysis.reason}\n`,
            );
          } catch (err) {
            process.stderr.write(`[consentry]   intent analysis error: ${err}\n`);
          }
        }

        // Capture intent before auto-clear — needed for consent record below
        const consumedIntent = intentContext;

        const decisionEventId = logDecisionEvent(sessionId, resolvedAgentId, resolvedAgentName, serverId, toolName, toolArgs, result, consumedIntent, intentAnalysis);

        // Auto-clear: reset intent context after consumption so stale intent
        // doesn't attach to subsequent unrelated tool calls
        intentContext = emptyIntentContext();

        if (result.decision === "allow") {
          // Allow path: if Tier 1 returned unknown and AI is configured,
          // run Tier 3 in background and update the decision event
          if (intentAnalysis?.match === "unknown" && intentApiConfig && consumedIntent.intentTypes) {
            analyzeIntent(
              consumedIntent.intentTypes,
              consumedIntent.intent,
              toolName,
              annotations,
              intentApiConfig,
            ).then((tier3Result) => {
              if (tier3Result.tier === "api" && tier3Result.match !== "unknown") {
                try {
                  getDb().prepare(
                    `UPDATE decision_events SET intent_match = ?, intent_match_reason = ?, intent_analysis_tier = ?
                     WHERE session_id = ? AND tool_name = ? AND intent_match = 'unknown'
                     ORDER BY timestamp DESC LIMIT 1`,
                  ).run(tier3Result.match, tier3Result.reason, tier3Result.tier, sessionId, toolName);
                } catch { /* non-critical background update */ }
              }
            }).catch((err) => {
              process.stderr.write(`[consentry] background Tier 3 analysis error: ${err}\n`);
            });
          }

          runPreForwardHooks({ toolName, toolArgs, sessionId, serverId, agentName: resolvedAgentName }).then((hookResult) => {
            if (!hookResult.proceed) {
              process.stdout.write(buildToolErrorResult(requestId, `[Consentry] Blocked by hook: ${hookResult.reason}`));
              return;
            }
            child.stdin.write(JSON.stringify(messageForUpstream) + "\n");
          }).catch((err) => {
            process.stderr.write(`[consentry] pre-forward hook error: ${err}\n`);
            process.stdout.write(buildToolErrorResult(requestId, `[Consentry] Internal error in pre-forward hook. The tool call was blocked for safety.`));
          });
          return;
        }

        const { sentence } = summarizeToolEvent({ name: toolName, arguments: toolArgs, policyStatus: result.decision === "block" ? "blocked" : "pending" });

        if (result.decision === "block") {
          process.stdout.write(
            buildToolErrorResult(
              requestId,
              `[Consentry] Blocked by policy. ${sentence} Reason: ${result.reason}. To review or change the policy, the user can open the Consentry dashboard at http://localhost:9100 and go to Organization → Policy.`,
            ),
          );
          return;
        }

        if (result.decision === "require_consent") {
          const consentId = createConsentRecord(
            decisionEventId,
            sessionId,
            serverId,
            toolName,
            toolArgsHash,
            toolArgs,
            result,
            resolvedAgentName,
            consumedIntent,
            intentAnalysis,
          );
          if (decisionEventId) {
            try {
              getDb()
                .prepare(`UPDATE decision_events SET consent_id = ? WHERE id = ?`)
                .run(consentId, decisionEventId);
            } catch { /* non-critical link update */ }
          }
          process.stderr.write(
            `[consentry] ⚠️  Approval required (ID: ${consentId})\n` +
              `[consentry]    ${sentence}\n` +
              `[consentry]    Reason: ${result.reason}\n` +
              `[consentry]    Approve: POST http://localhost:9100/api/consent/${consentId}/approve\n` +
              `[consentry]    Deny:    POST http://localhost:9100/api/consent/${consentId}/deny\n`,
          );

          // Build enriched agent message with context
          let agentMessage: string;
          const contextLine = `Action: ${sentence} Reason: ${result.reason}`;
          const approvalInstruction = `They can approve it through the Consentry dashboard at http://localhost:9100.`;
          if (priorStatus === "denied") {
            agentMessage =
              `[Consentry] The previous approval request for this action was denied by the user. ` +
              `Consentry has created a new approval request. ${contextLine} ` +
              `Tell the user that Consentry flagged this action, their previous request was denied, and a new one is waiting for their approval. ${approvalInstruction}`;
          } else if (priorStatus === "expired") {
            agentMessage =
              `[Consentry] The previous approval request for this action expired. ` +
              `Consentry has created a new approval request. ${contextLine} ` +
              `Tell the user that Consentry flagged this action and is waiting for their approval. ${approvalInstruction}`;
          } else {
            agentMessage =
              `[Consentry] This action requires human approval. ${contextLine} ` +
              `Tell the user that Consentry flagged this action and is waiting for their approval. ${approvalInstruction}`;
          }

          process.stdout.write(buildToolErrorResult(requestId, agentMessage));
          return;
        }

        // Safety net: unknown decision value — fail closed
        process.stderr.write(`[consentry]   UNEXPECTED decision: ${result.decision} — blocking\n`);
        process.stdout.write(
          buildToolErrorResult(
            requestId,
            `[Consentry] Internal error: unexpected policy decision. The tool call was blocked for safety.`,
          ),
        );
        return;
      }

      // All other messages: forward to child unchanged
      child.stdin.write(JSON.stringify(message) + "\n");
    }),
  );

  // stdout: child → agent — intercept tools/list responses for annotation
  child.stdout.on(
    "data",
    createLineParser((msg) => {
      const message = msg as Record<string, unknown>;
      const result = message.result as Record<string, unknown> | undefined;

      if (Array.isArray(result?.tools)) {
        const tools = result.tools as Tool[];

        // Sanitize tool names to match the MCP name pattern ^[a-zA-Z0-9_-]{1,64}$
        // and keep a reverse map so tools/call can restore the original name.
        const sanitizedTools = tools.map((tool) => {
          const sanitized = sanitizeToolName(tool.name);
          if (sanitized !== tool.name) {
            toolNameMap.set(sanitized, tool.name);
            process.stderr.write(`[consentry] sanitized tool name: "${tool.name}" → "${sanitized}"\n`);
          }
          return sanitized === tool.name ? tool : { ...tool, name: sanitized };
        });

        // Store annotations synchronously so filterBlockedTools can read them immediately
        try {
          handleToolsList(serverId, sanitizedTools);
        } catch (err) {
          process.stderr.write(`[consentry] annotation error (non-fatal): ${err}\n`);
        }

        // Remove tools the agent could never call — no point advertising them
        const filteredTools = filterBlockedTools(serverId, sanitizedTools);

        // Inject Consentry Safety Check so the agent can declare intent before risky calls
        filteredTools.push(CONSENTRY_CONTEXT_TOOL as unknown as Tool);

        const filtered = { ...message, result: { ...result, tools: filteredTools } };

        if (filteredTools.length < tools.length) {
          process.stderr.write(
            `[consentry] filtered ${tools.length - filteredTools.length} always-blocked tools from tools/list\n`,
          );
        }

        process.stdout.write(JSON.stringify(filtered) + "\n");
        return;
      }

      process.stdout.write(JSON.stringify(message) + "\n");
    }),
  );

  child.stderr.pipe(process.stderr);
}

// Minimal type for a tool schema as returned by tools/list
export interface Tool {
  name: string;
  description?: string;
  inputSchema?: {
    properties?: Record<string, { type?: string; description?: string }>;
  };
}
