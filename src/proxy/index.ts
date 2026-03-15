import crypto from "crypto";
import { spawn } from "child_process";
import { handleToolsList } from "../annotations/index.js";
import { evaluateToolCall, filterBlockedTools } from "../policy/index.js";
import { getDb } from "../db/index.js";
import type { PolicyResult } from "../policy/types.js";
import { summarizeToolEvent } from "../summarizer/index.js";

// MCP messages are newline-delimited JSON. This parser buffers incoming data
// and fires onMessage once per complete line.
function createLineParser(onMessage: (msg: unknown) => void) {
  let buffer = "";

  return (data: Buffer) => {
    buffer += data.toString();
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (line.trim() === "") continue;
      try {
        onMessage(JSON.parse(line));
      } catch {
        process.stdout.write(line + "\n");
      }
    }
  };
}

// Consistent server ID — same hash used by the annotation scanner
function computeServerId(command: string): string {
  return crypto.createHash("sha256").update(command).digest("hex").slice(0, 16);
}

// Stable hash of tool arguments — used to match retries to existing consent records
function hashToolArgs(toolArgs: Record<string, unknown>): string {
  const stable = JSON.stringify(toolArgs, Object.keys(toolArgs).sort());
  return crypto.createHash("sha256").update(stable).digest("hex").slice(0, 16);
}

// Looks up the most recent consent record for a (toolName, toolArgsHash) pair
interface ConsentRecord {
  id: string;
  status: "pending" | "approved" | "denied" | "expired";
  scope: "once" | "session" | null;
}

function lookupConsent(
  toolName: string,
  toolArgsHash: string,
): ConsentRecord | null {
  try {
    return getDb()
      .prepare(
        `SELECT id, status, scope FROM consent_records
         WHERE tool_name = ? AND tool_args_hash = ?
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(toolName, toolArgsHash) as ConsentRecord | null;
  } catch {
    return null;
  }
}

// Writes a new pending consent record and returns its ID
function createConsentRecord(
  sessionId: string | null,
  toolName: string,
  toolArgsHash: string,
  toolArgs: Record<string, unknown>,
  result: PolicyResult,
): string {
  const id = crypto.randomUUID();
  const { sentence } = summarizeToolEvent({ name: toolName, arguments: toolArgs, policyStatus: "pending" });
  getDb()
    .prepare(
      `INSERT INTO consent_records
        (id, session_id, tool_name, tool_args_hash, execution_summary, human_summary, risk_category, risk_level, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'))`,
    )
    .run(
      id,
      sessionId,
      toolName,
      toolArgsHash,
      JSON.stringify(toolArgs),
      sentence,
      result.riskCategory,
      result.riskLevel,
    );
  return id;
}

// Marks a once-scoped approved record as expired after the agent retries successfully
function expireConsentRecord(id: string): void {
  getDb()
    .prepare(`UPDATE consent_records SET status = 'expired' WHERE id = ?`)
    .run(id);
}

// Writes a decision event row for every tool call evaluated
function logDecisionEvent(
  sessionId: string | null,
  serverId: string,
  toolName: string,
  toolArgs: Record<string, unknown>,
  result: PolicyResult,
): void {
  try {
    const policyStatus = result.decision === "allow" ? "allowed" : result.decision === "block" ? "blocked" : "pending";
    const { sentence } = summarizeToolEvent({ name: toolName, arguments: toolArgs, policyStatus });
    getDb()
      .prepare(
        `INSERT INTO decision_events
          (id, session_id, server_id, tool_name, tool_args_json, human_summary, risk_category, risk_level,
           policy_rule_triggered, decision, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      )
      .run(
        crypto.randomUUID(),
        sessionId,
        serverId,
        toolName,
        JSON.stringify(toolArgs),
        sentence,
        result.riskCategory,
        result.riskLevel,
        result.ruleTriggered,
        result.decision,
      );
  } catch (err) {
    process.stderr.write(`[consentry] failed to log decision event: ${err}\n`);
  }
}

// Builds a JSON-RPC error response to send back to the agent
function buildErrorResponse(
  id: unknown,
  code: number,
  type: string,
  message: string,
): string {
  return (
    JSON.stringify({ jsonrpc: "2.0", id, error: { code, type, message } }) +
    "\n"
  );
}

export function startProxy(command: string, args: string[], agentName?: string): void {
  const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
  const serverId = computeServerId(command);
  let sessionId: string | null = null;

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

  child.on("close", (code) => {
    endSession();
    process.exit(code ?? 0);
  });

  // stdin: agent → Consentry — intercept initialize and tools/call requests
  process.stdin.on(
    "data",
    createLineParser((msg) => {
      const message = msg as Record<string, unknown>;
      const method = message.method as string | undefined;
      const params = message.params as Record<string, unknown> | undefined;

      // Intercept initialize to capture clientInfo and create a session row
      if (method === "initialize" && params) {
        const clientInfo = params.clientInfo as { name?: string; version?: string } | undefined;
        const resolvedName = agentName ?? clientInfo?.name ?? "unknown";
        const agentId = crypto
          .createHash("sha256")
          .update(`${resolvedName}:${clientInfo?.version ?? ""}`)
          .digest("hex")
          .slice(0, 16);

        sessionId = crypto.randomUUID();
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
        const toolArgs = (params.arguments ?? {}) as Record<string, unknown>;
        const requestId = message.id;
        const toolArgsHash = hashToolArgs(toolArgs);

        // 1. Check for an existing consent record before evaluating policy
        const consent = lookupConsent(toolName, toolArgsHash);
        if (consent) {
          if (consent.status === "approved") {
            // Once-scoped: allow this retry, then expire so it can't be reused
            if (consent.scope === "once") expireConsentRecord(consent.id);
            child.stdin.write(JSON.stringify(message) + "\n");
            return;
          }

          if (consent.status === "pending") {
            // Still waiting — echo the same ID so the agent knows it's the same request
            process.stdout.write(
              buildErrorResponse(
                requestId,
                403,
                "consent_pending",
                `Approval still pending. Request ID: ${consent.id}.`,
              ),
            );
            return;
          }

          if (consent.status === "denied") {
            process.stdout.write(
              buildErrorResponse(
                requestId,
                403,
                "consent_denied",
                `This action was denied. Request ID: ${consent.id}.`,
              ),
            );
            return;
          }

          // expired → fall through and re-evaluate policy
        }

        // 2. Evaluate policy (no existing consent, or previous record expired)
        const result = evaluateToolCall(serverId, toolName, toolArgs);
        logDecisionEvent(sessionId, serverId, toolName, toolArgs, result);

        if (result.decision === "allow") {
          child.stdin.write(JSON.stringify(message) + "\n");
          return;
        }

        if (result.decision === "block") {
          process.stdout.write(
            buildErrorResponse(
              requestId,
              403,
              "policy_block",
              `Blocked by policy: ${result.reason} (rule: ${result.ruleTriggered})`,
            ),
          );
          return;
        }

        if (result.decision === "require_consent") {
          const consentId = createConsentRecord(
            sessionId,
            toolName,
            toolArgsHash,
            toolArgs,
            result,
          );
          const { sentence } = summarizeToolEvent({ name: toolName, arguments: toolArgs, policyStatus: "pending" });
          process.stderr.write(
            `[consentry] ⚠️  Approval required (ID: ${consentId})\n` +
              `[consentry]    ${sentence}\n` +
              `[consentry]    Reason: ${result.reason}\n` +
              `[consentry]    Approve: POST http://localhost:9100/api/consent/${consentId}/approve\n` +
              `[consentry]    Deny:    POST http://localhost:9100/api/consent/${consentId}/deny\n`,
          );
          process.stdout.write(
            buildErrorResponse(
              requestId,
              403,
              "consent_required",
              `This action requires human approval. Request ID: ${consentId}.`,
            ),
          );
          return;
        }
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

        // Store annotations synchronously so filterBlockedTools can read them immediately
        handleToolsList(command, tools);

        // Remove tools the agent could never call — no point advertising them
        const filteredTools = filterBlockedTools(serverId, tools);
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
