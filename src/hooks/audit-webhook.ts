// ---------------------------------------------------------------------------
// Audit webhook hook — POSTs a tool call event to a user-configured URL
// before forwarding. Always returns { proceed: true }; a failed or slow
// webhook never blocks the call. This is a best-effort audit trail, not a
// gate.
//
// Intended for teams that need to pipe Consentry decisions into an external
// system (Slack, SIEM, custom audit log, etc.) without modifying core code.
//
// Config: hooks.auditWebhook.url (required), hooks.auditWebhook.headers
// (optional, e.g. { Authorization: "Bearer ..." }).
// ---------------------------------------------------------------------------

import type { PreForwardHook } from "./index.js";
import type { AuditWebhookConfig } from "./config.js";

const REQUEST_TIMEOUT_MS = 5_000;

export function createAuditWebhookHook(
  cfg: Partial<AuditWebhookConfig>,
): PreForwardHook {
  const url = cfg.url?.trim() ?? "";
  const headers = cfg.headers ?? {};

  if (!url) {
    process.stderr.write(
      "[consentry] audit-webhook enabled but no URL configured — hook is a no-op\n",
    );
    return () => ({ proceed: true });
  }

  return ({ toolName, toolArgs, sessionId, serverId, agentName }) => {
    // Fire-and-forget — kick off the POST but don't await it.
    // A slow or dead webhook must never delay tool call forwarding.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        timestamp: new Date().toISOString(),
        serverId,
        sessionId,
        agentName,
        toolName,
        toolArgs,
      }),
      signal: controller.signal,
    })
      .catch((err) => {
        process.stderr.write(
          `[consentry] audit-webhook POST failed (non-fatal): ${err}\n`,
        );
      })
      .finally(() => clearTimeout(timer));

    return { proceed: true };
  };
}
