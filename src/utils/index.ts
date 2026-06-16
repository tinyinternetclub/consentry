// ---------------------------------------------------------------------------
// Shared utility functions — single source of truth.
//
// These are used by the proxy, config, hooks, and potentially the dashboard.
// Any change here propagates everywhere automatically.
// ---------------------------------------------------------------------------

import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";

type RemoteConnectorNameCache = {
  expiresAt: number;
  names: Map<string, string>;
};

let remoteConnectorNameCache: RemoteConnectorNameCache | null = null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isOpaqueServerIdentifier(value: string): boolean {
  const trimmed = value.trim();
  const compact = trimmed.replace(/\s+/g, "-");
  return /^[a-f0-9]{16}$/i.test(trimmed) || UUID_RE.test(trimmed) || UUID_RE.test(compact);
}

/**
 * Consistent server ID — SHA-256(command + args).slice(0, 16).
 * Used by the proxy, config, annotations, and anywhere a server needs
 * a stable identifier derived from its underlying command.
 * Args are included so two servers sharing the same runtime (e.g. "node")
 * get distinct IDs based on their entry-point path.
 */
export function computeServerId(command: string, args: string[] = []): string {
  const key = args.length ? `${command} ${args.join(" ")}` : command;
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);
}

/**
 * Convert a machine/server key into a human-readable label.
 * Examples:
 *   filesystem            -> Filesystem
 *   Desktop_Commander     -> Desktop Commander
 *   local-agent-mode-foo  -> Foo
 */
export function humanizeServerKey(serverKey: string): string {
  if (isOpaqueServerIdentifier(serverKey)) return serverKey;

  const normalized = serverKey
    .replace(/^local-agent-mode-/, "")
    .replace(/[_-]+/g, " ")
    .trim();

  if (!normalized) return serverKey;

  return normalized
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getClaudeSessionRoots(): string[] {
  return [
    path.join(os.homedir(), "Library", "Application Support", "Claude", "local-agent-mode-sessions"),
    path.join(os.homedir(), "Library", "Application Support", "Claude", "claude-code-sessions"),
  ];
}

function collectJsonFiles(root: string, limit = 200): string[] {
  const files: string[] = [];
  const stack = [root];

  while (stack.length > 0 && files.length < limit) {
    const current = stack.pop();
    if (!current) continue;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (files.length >= limit) break;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (entry.isFile() && entry.name.endsWith(".json")) {
        files.push(fullPath);
      }
    }
  }

  return files;
}

function loadRemoteConnectorNamesFromClaudeSessions(): Map<string, string> {
  const now = Date.now();
  if (remoteConnectorNameCache && remoteConnectorNameCache.expiresAt > now) {
    return remoteConnectorNameCache.names;
  }

  const names = new Map<string, string>();

  for (const root of getClaudeSessionRoots()) {
    for (const filePath of collectJsonFiles(root)) {
      let raw: string;
      try {
        raw = fs.readFileSync(filePath, "utf8");
      } catch {
        continue;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }

      const remoteServers = (parsed as {
        remoteMcpServersConfig?: Array<{ uuid?: unknown; name?: unknown }>;
      }).remoteMcpServersConfig;
      if (!Array.isArray(remoteServers)) continue;

      for (const server of remoteServers) {
        const uuid = typeof server?.uuid === "string" ? server.uuid.trim() : "";
        const name = typeof server?.name === "string" ? server.name.trim() : "";
        const normalizedUuid = uuid.toLowerCase();
        if (!normalizedUuid || !name || names.has(normalizedUuid)) continue;
        names.set(normalizedUuid, name);
      }
    }
  }

  remoteConnectorNameCache = {
    expiresAt: now + 10_000,
    names,
  };

  return names;
}

export function resolveRemoteConnectorDisplayName(serverKey: string): string | null {
  const normalizedKey = serverKey.trim().toLowerCase();
  if (!normalizedKey) return null;

  const candidateKeys = new Set<string>([normalizedKey]);
  if (normalizedKey.includes(" ")) {
    candidateKeys.add(normalizedKey.replace(/\s+/g, "-"));
  }

  const names = loadRemoteConnectorNamesFromClaudeSessions();
  for (const candidateKey of candidateKeys) {
    const mappedName = names.get(candidateKey);
    if (mappedName?.trim()) return mappedName.trim();
  }

  return null;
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
 * Parse a Claude Code MCP tool identifier like "mcp__<serverKey>__<toolName>".
 * Handles UUID-based remote connectors and named local/extension servers
 * (e.g. "mcp__Desktop_Commander__start_process").
 *
 * isNamedServer = true  → named server (e.g. filesystem, Desktop_Commander)
 * isNamedServer = false → UUID-based remote connector
 *
 * The hook uses isNamedServer to decide whether to check the proxied-servers
 * list before evaluating: named servers handled by the stdio proxy are skipped,
 * while named servers not in the proxy (e.g. DC in Claude Code) are evaluated.
 *
 * Returns null if the string doesn't match the mcp__ format at all.
 */
export function parseMcpToolIdentifier(identifier: string): {
  serverKey: string;
  toolName: string;
  serverId: string;
  isNamedServer: boolean;
} | null {
  if (!identifier.startsWith('mcp__')) return null;
  const rest = identifier.slice(5);       // drop 'mcp__'
  const sep  = rest.indexOf('__');
  if (sep === -1) return null;
  const serverKey = rest.slice(0, sep);
  const toolName  = rest.slice(sep + 2);
  if (!serverKey || !toolName) return null;
  const isNamedServer = !UUID_RE.test(serverKey);
  const serverId = computeServerId(serverKey);
  return { serverKey, toolName, serverId, isNamedServer };
}

export function parseHookToolIdentifier(identifier: string): {
  serverKey: string;
  toolName: string;
  serverId: string;
  isNamedServer: boolean;
  originKind: "mcp_remote" | "mcp_named" | "extension_named";
} | null {
  const mcpParsed = parseMcpToolIdentifier(identifier);
  if (mcpParsed) {
    return {
      ...mcpParsed,
      originKind: mcpParsed.isNamedServer ? "mcp_named" : "mcp_remote",
    };
  }

  const sep = identifier.indexOf(":");
  if (sep <= 0 || sep === identifier.length - 1) return null;
  const serverKey = identifier.slice(0, sep).trim();
  const toolName = identifier.slice(sep + 1).trim();
  if (!serverKey || !toolName) return null;

  return {
    serverKey,
    toolName,
    serverId: computeServerId(serverKey),
    isNamedServer: true,
    originKind: "extension_named",
  };
}

type InstalledExtensionSurface = {
  displayName: string;
  manifestName: string;
  toolNames: string[];
};

function getClaudeExtensionsInstallationsPath(): string {
  return path.join(
    os.homedir(),
    "Library", "Application Support", "Claude", "extensions-installations.json",
  );
}

function normalizeExtensionKey(value: string): string {
  return value.trim().toLowerCase();
}

function slugifyToolFragment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function listInstalledExtensionSurfaces(): InstalledExtensionSurface[] {
  try {
    const raw = JSON.parse(fs.readFileSync(getClaudeExtensionsInstallationsPath(), "utf8")) as {
      extensions?: Record<string, {
        manifest?: {
          name?: string;
          display_name?: string;
          tools?: { name: string }[];
        };
      }>;
    };

    return Object.values(raw.extensions ?? {}).map((entry) => ({
      displayName: entry.manifest?.display_name?.trim() || entry.manifest?.name?.trim() || "",
      manifestName: entry.manifest?.name?.trim() || "",
      toolNames: (entry.manifest?.tools ?? [])
        .map((tool) => tool.name?.trim())
        .filter((tool): tool is string => Boolean(tool)),
    })).filter((entry) => entry.displayName.length > 0);
  } catch {
    return [];
  }
}

function resolvePlainExtensionToolIdentifier(
  identifier: string,
  toolInput: Record<string, unknown> = {},
): {
  serverKey: string;
  toolName: string;
  serverId: string;
  isNamedServer: boolean;
  originKind: "extension_named";
} | null {
  const normalizedIdentifier = normalizeExtensionKey(identifier);
  if (!normalizedIdentifier) return null;

  const installed = listInstalledExtensionSurfaces();
  const useMatch = identifier.match(/^Use\s+(.+)$/i);
  const requestedName = useMatch?.[1]?.trim() ?? identifier.trim();
  const normalizedRequested = normalizeExtensionKey(requestedName);

  const surface = installed.find((entry) => {
    return (
      normalizeExtensionKey(entry.displayName) === normalizedRequested ||
      normalizeExtensionKey(entry.manifestName) === normalizedRequested
    );
  });

  if (!surface) return null;

  const useCandidate = `use_${slugifyToolFragment(surface.displayName)}`;
  const manifestUseCandidate = `use_${slugifyToolFragment(surface.manifestName)}`;
  const explicitUseTool = surface.toolNames.find((name) => /^use_/i.test(name));

  let toolName = identifier.trim();

  if (
    useMatch &&
    (
      typeof toolInput.code === "string" ||
      typeof toolInput.fileKey === "string" ||
      typeof toolInput.nodeId === "string"
    )
  ) {
    toolName = explicitUseTool ?? useCandidate;
  } else if (surface.toolNames.length === 1) {
    toolName = surface.toolNames[0];
  } else if (explicitUseTool && useMatch) {
    toolName = explicitUseTool;
  } else if (useMatch && surface.manifestName) {
    toolName = manifestUseCandidate || useCandidate;
  }

  return {
    serverKey: surface.displayName,
    toolName,
    serverId: computeServerId(surface.displayName),
    isNamedServer: true,
    originKind: "extension_named",
  };
}

export function resolveHookToolIdentifier(
  identifier: string,
  toolInput: Record<string, unknown> = {},
): {
  serverKey: string;
  toolName: string;
  serverId: string;
  isNamedServer: boolean;
  originKind: "mcp_remote" | "mcp_named" | "extension_named";
} | null {
  return parseHookToolIdentifier(identifier) ?? resolvePlainExtensionToolIdentifier(identifier, toolInput);
}

export function hashToolArgs(toolArgs: Record<string, unknown>): string {
  const sortedKeys = Object.keys(toolArgs).sort();
  const normalized: Record<string, unknown> = {};
  for (const key of sortedKeys) {
    const val = toolArgs[key];
    normalized[key] =
      typeof val === "string" && looksLikePath(val) ? normalizePath(val) : val;
  }
  const stable = JSON.stringify(normalized, sortedKeys);
  return crypto.createHash("sha256").update(stable).digest("hex").slice(0, 16);
}

export function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}
