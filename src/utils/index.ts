// ---------------------------------------------------------------------------
// Shared utility functions — single source of truth.
//
// These are used by the proxy, config, hooks, and potentially the dashboard.
// Any change here propagates everywhere automatically.
// ---------------------------------------------------------------------------

import crypto from "crypto";
import path from "path";
import os from "os";

/**
 * Consistent server ID — SHA-256(command).slice(0, 16).
 * Used by the proxy, config, annotations, and anywhere a server needs
 * a stable identifier derived from its underlying command.
 */
export function computeServerId(command: string): string {
  return crypto.createHash("sha256").update(command).digest("hex").slice(0, 16);
}

/**
 * Returns true if the string looks like a filesystem path.
 */
export function looksLikePath(value: string): boolean {
  return (
    value.startsWith("/") ||
    value.startsWith("~/") ||
    value === "~" ||
    value.startsWith("./") ||
    value.startsWith("../")
  );
}

/**
 * Normalize a string value that looks like a filesystem path so that
 * ~/code, /Users/foo/code, and ./code all hash the same way.
 */
export function normalizePath(value: string): string {
  if (value.startsWith("~/") || value === "~") {
    value = path.join(os.homedir(), value.slice(1));
  }
  return path.resolve(value);
}

/**
 * Stable hash of tool arguments with path normalization.
 * Path-like string values are normalized so ~/code and /Users/foo/code
 * produce the same hash. Used by the proxy (consent matching) and
 * hooks (loop detection).
 */
/**
 * Parse a Claude Code MCP tool identifier like "mcp__<uuid>__<toolName>".
 * Only matches UUID-based remote connectors — named local servers
 * (e.g. "mcp__filesystem__read_file") are already handled by the stdio proxy
 * and must not be double-enforced by the hook.
 * Returns null if the string doesn't match.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMcpToolIdentifier(identifier: string): {
  serverKey: string;
  toolName: string;
  serverId: string;
} | null {
  const match = identifier.match(/^mcp__([^_]+(?:-[^_]+)*)__(.+)$/);
  if (!match) return null;
  const [, serverKey, toolName] = match;
  if (!UUID_RE.test(serverKey)) return null;
  const serverId = computeServerId(serverKey);
  return { serverKey, toolName, serverId };
}

export function hashToolArgs(toolArgs: Record<string, unknown>): string {
  const normalized: Record<string, unknown> = {};
  for (const key of Object.keys(toolArgs).sort()) {
    const val = toolArgs[key];
    normalized[key] =
      typeof val === "string" && looksLikePath(val) ? normalizePath(val) : val;
  }
  const stable = JSON.stringify(normalized, Object.keys(normalized).sort());
  return crypto.createHash("sha256").update(stable).digest("hex").slice(0, 16);
}
