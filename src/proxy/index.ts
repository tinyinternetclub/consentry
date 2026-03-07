import crypto from "crypto";
import { spawn } from "child_process";
import { handleToolsList } from "../annotations/index.js";
import { evaluateToolCall } from "../policy/index.js";
import { getDb } from "../db/index.js";
import type { PolicyResult } from "../policy/types.js";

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

// Writes a decision event row for every tool call evaluated
function logDecisionEvent(
  serverId: string,
  toolName: string,
  toolArgs: Record<string, unknown>,
  result: PolicyResult,
): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO decision_events
          (id, server_id, tool_name, extracted_target, risk_category, risk_level,
           policy_rule_triggered, decision, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      )
      .run(
        crypto.randomUUID(),
        serverId,
        toolName,
        JSON.stringify(toolArgs),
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

export function startProxy(command: string, args: string[]): void {
  const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
  const serverId = computeServerId(command);

  // stdin: agent → Consentry — intercept tools/call requests
  process.stdin.on(
    "data",
    createLineParser((msg) => {
      const message = msg as Record<string, unknown>;
      const method = message.method as string | undefined;
      const params = message.params as Record<string, unknown> | undefined;

      if (method === "tools/call" && params) {
        const toolName = params.name as string;
        const toolArgs = (params.arguments ?? {}) as Record<string, unknown>;
        const requestId = message.id;

        const result = evaluateToolCall(serverId, toolName, toolArgs);
        logDecisionEvent(serverId, toolName, toolArgs, result);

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
          // Consent store + full flow is Step 6 — for now notify via stderr and block
          const requestUuid = crypto.randomUUID();
          process.stderr.write(
            `[consentry] ⚠️  Approval required (ID: ${requestUuid}): ${toolName}\n` +
              `[consentry]    Reason: ${result.reason}\n` +
              `[consentry]    Run: consentry approve ${requestUuid}\n`,
          );
          process.stdout.write(
            buildErrorResponse(
              requestId,
              403,
              "policy_block",
              `This action requires human approval. Request ID: ${requestUuid}.`,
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
        handleToolsList(command, result.tools as Tool[]).catch((err) => {
          process.stderr.write(`[consentry] annotation error: ${err}\n`);
        });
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
