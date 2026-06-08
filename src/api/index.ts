import fs from "fs";
import os from "os";
import path from "path";
import util from "util";
import { execSync } from "child_process";
import express from "express";
import {
  expireStaleConsentRequests,
  getDb,
  getEffectiveConsentStatusCase,
  reconcileConsentReferences,
  refreshDb,
} from "../db/index.js";
import { getSessionBudgetController, loadHooks } from "../hooks/loader.js";
import { getActiveSessionId } from "../proxy/index.js";
import {
  listClaudeDesktopServers,
  listConfiguredMcpServers,
  computeServerId,
  isWrapped,
  wrapEntry,
  unwrappedCommand,
  unwrappedArgs,
  addClaudeDesktopServer,
  isDaemonActive,
  syncClaudeDesktopServers,
  syncOtherClientServers,
  detectClientConfigPath,
  type McpServerEntry,
  type ConfiguredMcpServer,
} from "../config/index.js";
import {
  CONNECTOR_MANIFEST,
  lookupCatalog,
  lookupConnectorByTool,
} from "../catalog/index.js";
import { loadPolicy, savePolicy, resetPolicy } from "../policy/index.js";
import { DEFAULT_POLICY, type PolicyDecisionDetails } from "../policy/types.js";
import {
  loadConsentryConfig,
  saveConsentryConfig,
  type ConsentryConfig,
} from "../hooks/config.js";
import {
  humanizeServerKey,
  isOpaqueServerIdentifier,
  readJsonFile,
  resolveRemoteConnectorDisplayName,
} from "../utils/index.js";
import { backfillLayeredRiskFields } from "../risk-model/index.js";

/** Returns true if `consentry hook` is wired into ~/.claude/settings.json PreToolUse hooks. */
function isHookRegistered(): boolean {
  try {
    const raw = fs.readFileSync(
      path.join(os.homedir(), ".claude", "settings.json"),
      "utf8",
    );
    const settings = JSON.parse(raw) as Record<string, unknown>;
    const groups = (settings?.hooks as Record<string, unknown>)
      ?.PreToolUse as unknown[];
    if (!Array.isArray(groups)) return false;
    return groups.some((group: unknown) => {
      const hooks = (group as Record<string, unknown>)?.hooks as unknown[];
      return (
        Array.isArray(hooks) &&
        hooks.some(
          (h: unknown) =>
            typeof (h as Record<string, unknown>)?.command === "string" &&
            ((h as Record<string, unknown>).command as string).includes(
              "consentry",
            ),
        )
      );
    });
  } catch {
    return false;
  }
}

const DEFAULT_API_PORT = 9100;

function formatUnknownError(err: unknown): string {
  if (err instanceof Error) return err.stack || err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return util.inspect(err, { depth: 4, breakLength: 120 });
  }
}

type ApiLocalServer = {
  id: string;
  name: string;
  description: string;
  command: string;
  args: string[];
  source: string;
  registry_identifier: string | null;
  protected: boolean;
  clientSurfaces: string[];
  configSources: string[];
  integrationTypes: string[];
  policyEnforcementPaths: string[];
  configPaths: string[];
  last_scanned: string | null;
  call_count: number;
  tools: {
    name: string;
    description: string;
    riskLevel: "low" | "medium" | "high" | "critical";
    riskSubtype: string;
    classifiedBy: "catalog" | "ai" | "unclassified";
  }[];
};

type ApiConnectorTool = {
  name: string;
  riskType: string;
  riskSubtype: string;
  description: string;
};

type ApiConnector = {
  id: string;
  displayName: string;
  description: string;
  type: "remote";
  source: "configured" | "activity";
  evidence: string[];
  hookActive: boolean;
  tools: ApiConnectorTool[];
};

type ApiConnectorDebug = {
  configuredConnectorIds: string[];
  observedConnectorIds: string[];
  mergedConnectorIds: string[];
};

type ApiExtensionTool = {
  name: string;
  description: string;
};

type ApiExtension = {
  id: string;
  name: string;
  displayName: string;
  description: string;
  installedAt: string | null;
  source: string;
  enabled: boolean;
  settingsPresent: boolean;
  observedCallCount: number;
  evidence: string[];
  tools: ApiExtensionTool[];
  homepage?: string;
  documentation?: string;
  allowedDirectories?: string[];
};

type ApiIntegrationSurface = {
  id: string;
  kind: "local_server" | "remote_connector" | "installed_extension";
  displayName: string;
  description: string;
  callCount: number;
  evidence: string[];
  tools: Array<ApiConnectorTool | ApiExtensionTool>;
  localServer?: ApiLocalServer;
  remoteConnector?: ApiConnector;
  installedExtension?: ApiExtension;
};

function getClaudeExtensionsInstallationsPath(): string {
  return path.join(
    os.homedir(),
    "Library",
    "Application Support",
    "Claude",
    "extensions-installations.json",
  );
}

function getClaudeExtensionSettingsPath(id: string): string {
  return path.join(
    os.homedir(),
    "Library",
    "Application Support",
    "Claude",
    "Claude Extensions Settings",
    `${id}.json`,
  );
}

function getClaudeExtensionInstallPath(id: string): string {
  return path.join(
    os.homedir(),
    "Library",
    "Application Support",
    "Claude",
    "Claude Extensions",
    id,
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

function readInstalledExtensionManifest(id: string): {
  tools?: { name?: string; description?: string }[];
} | null {
  const manifestPath = path.join(
    getClaudeExtensionInstallPath(id),
    "manifest.json",
  );
  return readJsonFile<{
    tools?: { name?: string; description?: string }[];
  } | null>(manifestPath, null);
}

function extractToolsFromBuiltFile(filePath: string): ApiExtensionTool[] {
  try {
    const source = fs.readFileSync(filePath, "utf8");
    const byName = new Map<string, ApiExtensionTool>();
    const pattern =
      /name:\s*['"]([^'"]+)['"][\s\S]{0,400}?description:\s*['"]([^'"]*)['"]/g;

    for (const match of source.matchAll(pattern)) {
      const name = match[1]?.trim();
      if (!name) continue;
      if (byName.has(name)) continue;
      byName.set(name, {
        name,
        description: match[2]?.trim() ?? "",
      });
    }

    return [...byName.values()];
  } catch (err) {
    process.stderr.write(
      `[consentry] failed to extract tools from built file: ${err instanceof Error ? err.message : err}\n`,
    );
    return [];
  }
}

function listInstalledExtensionTools(
  id: string,
  manifestTools?: { name?: string; description?: string }[],
): ApiExtensionTool[] {
  const normalize = (
    tools: { name?: string; description?: string }[],
  ): ApiExtensionTool[] =>
    tools
      .map((tool) => ({
        name: tool.name?.trim() ?? "",
        description: tool.description?.trim() ?? "",
      }))
      .filter((tool) => tool.name.length > 0);

  const manifestDefined = normalize(manifestTools ?? []);
  if (manifestDefined.length > 0) return manifestDefined;

  const installedManifestDefined = normalize(
    readInstalledExtensionManifest(id)?.tools ?? [],
  );
  if (installedManifestDefined.length > 0) return installedManifestDefined;

  const installPath = getClaudeExtensionInstallPath(id);
  const candidates = [
    path.join(installPath, "build", "tools", "index.js"),
    path.join(installPath, "build", "server", "handler.js"),
  ];

  const merged = new Map<string, ApiExtensionTool>();
  for (const candidate of candidates) {
    for (const tool of extractToolsFromBuiltFile(candidate)) {
      if (!merged.has(tool.name)) merged.set(tool.name, tool);
    }
  }

  return [...merged.values()];
}

function listInstalledExtensionToolNames(): string[] {
  try {
    const raw = JSON.parse(
      fs.readFileSync(getClaudeExtensionsInstallationsPath(), "utf8"),
    ) as {
      extensions?: Record<
        string,
        {
          manifest?: {
            name?: string;
            display_name?: string;
            tools?: { name?: string }[];
          };
        }
      >;
    };

    const names = new Set<string>();
    for (const [id, entry] of Object.entries(raw.extensions ?? {})) {
      const displayName = entry.manifest?.display_name?.trim() || "";
      const manifestName = entry.manifest?.name?.trim() || "";
      for (const tool of listInstalledExtensionTools(
        id,
        entry.manifest?.tools,
      )) {
        if (tool.name.trim()) names.add(tool.name.trim().toLowerCase());
      }
      if (displayName) names.add(`use_${slugifyToolFragment(displayName)}`);
      if (manifestName) names.add(`use_${slugifyToolFragment(manifestName)}`);
    }
    return [...names];
  } catch (err) {
    process.stderr.write(
      `[consentry] failed to list extension tool names: ${err instanceof Error ? err.message : err}\n`,
    );
    return [];
  }
}

function localServerDescription(name: string): string {
  const key = name.trim().toLowerCase();
  if (key === "filesystem")
    return "Read, write, and manage files on the local filesystem.";
  if (key === "obsidian-vault")
    return "Read, write, and search notes in an Obsidian vault.";
  if (key === "github")
    return "Access GitHub repositories, issues, pull requests, and code search.";
  if (key === "notion")
    return "Search, read, create, and update pages and databases in Notion.";
  return `MCP server: ${humanizeServerKey(name)}`;
}

function riskLevelFromMetadata(
  riskType: string | null,
  riskSubtype: string | null,
): "low" | "medium" | "high" | "critical" {
  if (riskType === "shell_command") return "critical";
  if (riskType === "filesystem_path") {
    if (riskSubtype === "delete") return "critical";
    if (riskSubtype === "write" || riskSubtype === "execute") return "high";
    return "medium";
  }
  if (riskType === "network_target") {
    if (riskSubtype === "delete") return "high";
    if (riskSubtype === "write" || riskSubtype === "network_send")
      return "medium";
    return "low";
  }
  if (riskSubtype === "delete") return "high";
  if (riskSubtype === "write" || riskSubtype === "execute") return "medium";
  return "low";
}

function listLocalServers(): ApiLocalServer[] {
  refreshDb();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
         s.id, s.name, s.command, s.args,
         s.source, s.registry_identifier,
         s.last_scanned,
         COUNT(de.id) AS call_count
       FROM servers s
       LEFT JOIN decision_events de ON de.server_id = s.id
       GROUP BY s.id
       ORDER BY s.name`,
    )
    .all() as Record<string, unknown>[];

  let configuredServers: ConfiguredMcpServer[] = [];
  try {
    configuredServers = listConfiguredMcpServers();
  } catch {
    /* ignore config read failures */
  }

  const configuredById = new Map<string, ConfiguredMcpServer[]>();
  for (const configured of configuredServers) {
    const command = isWrapped(configured.entry)
      ? (unwrappedCommand(configured.entry) ?? configured.command)
      : configured.command;
    const args = isWrapped(configured.entry)
      ? unwrappedArgs(configured.entry)
      : configured.args;
    const id = computeServerId(command, args);
    const existing = configuredById.get(id) ?? [];
    existing.push(configured);
    configuredById.set(id, existing);
  }

  return rows
    .filter((s) => configuredById.has(s.id as string))
    .map((s) => {
      let args: string[] = [];
      try {
        args = JSON.parse((s.args as string) || "[]");
      } catch {
        /* ignore */
      }
      const matchingConfigs = configuredById.get(s.id as string) ?? [];
      const wrappedConfig = matchingConfigs.find((entry) =>
        isWrapped(entry.entry),
      );
      const preferredConfig = wrappedConfig ?? matchingConfigs[0];
      const isProtected = Boolean(wrappedConfig);
      const displayCommand =
        preferredConfig && isWrapped(preferredConfig.entry)
          ? (unwrappedCommand(preferredConfig.entry) ?? (s.command as string))
          : (preferredConfig?.entry.command ??
            preferredConfig?.entry.url ??
            (s.command as string));
      const displayArgs =
        preferredConfig && isWrapped(preferredConfig.entry)
          ? unwrappedArgs(preferredConfig.entry)
          : (preferredConfig?.args ?? args);

      const tools = db
        .prepare(
          `SELECT tool_name, description, risk_type, risk_subtype, classified_by
         FROM tool_metadata
         WHERE connector_id = ?
         ORDER BY tool_name COLLATE NOCASE ASC`,
        )
        .all(s.id as string) as Array<{
        tool_name: string;
        description: string | null;
        risk_type: string | null;
        risk_subtype: string | null;
        classified_by: string | null;
      }>;

      return {
        id: s.id as string,
        name: s.name as string,
        description: localServerDescription(s.name as string),
        command: displayCommand,
        args: displayArgs,
        source: (s.source as string) || "manual",
        registry_identifier: (s.registry_identifier as string | null) ?? null,
        protected: isProtected,
        clientSurfaces: [
          ...new Set(matchingConfigs.map((entry) => entry.clientSurface)),
        ],
        configSources: [
          ...new Set(matchingConfigs.map((entry) => entry.configSource)),
        ],
        integrationTypes: [
          ...new Set(matchingConfigs.map((entry) => entry.integrationType)),
        ],
        policyEnforcementPaths: [
          ...new Set(
            matchingConfigs.map((entry) => entry.policyEnforcementPath),
          ),
        ],
        configPaths: [
          ...new Set(matchingConfigs.map((entry) => entry.configPath)),
        ],
        last_scanned: (s.last_scanned as string | null) ?? null,
        call_count: Number(s.call_count ?? 0),
        tools: tools.map((tool) => ({
          name: tool.tool_name,
          description: tool.description ?? "",
          riskLevel: riskLevelFromMetadata(tool.risk_type, tool.risk_subtype),
          riskSubtype: tool.risk_subtype ?? "unknown",
          classifiedBy:
            tool.classified_by === "ai" || tool.classified_by === "catalog"
              ? tool.classified_by
              : "unclassified",
        })),
      };
    });
}

type ObservedRemoteConnector = {
  id: string;
  displayName: string;
};

function getObservedRemoteConnectors(): ObservedRemoteConnector[] {
  refreshDb();
  const rows = getDb()
    .prepare(
      `SELECT server_key, surface_label, MAX(observed_at) AS last_seen
       FROM hook_observations
       WHERE surface_kind = 'remote_connector'
         AND server_key IS NOT NULL
         AND TRIM(server_key) != ''
       GROUP BY server_key, surface_label
       ORDER BY last_seen DESC`,
    )
    .all() as Array<{
    server_key: string | null;
    surface_label: string | null;
    last_seen: string | null;
  }>;

  const seen = new Set<string>();
  const connectors: ObservedRemoteConnector[] = [];

  for (const row of rows) {
    const id = row.server_key?.trim().toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const displayName =
      resolveConnectorAlias(id) ??
      (row.surface_label?.trim() ||
        resolveRemoteConnectorDisplayName(id) ||
        humanizeServerKey(id));

    connectors.push({ id, displayName });
  }

  return connectors;
}

function listRemoteConnectors(): ApiConnector[] {
  const hookActive = isHookRegistered();
  const configuredConnectorIds = getConfiguredRemoteConnectorIds();
  const observedConnectors = getObservedRemoteConnectors();
  const observedConnectorIds = new Set(
    observedConnectors.map((connector) => connector.id),
  );
  const connectorIds = new Set<string>([
    ...configuredConnectorIds,
    ...observedConnectorIds,
  ]);

  // Build a reverse index: tool name → manifest entry (for tool-name-based UUID matching)
  const manifestToolIndex = new Map<
    string,
    (typeof CONNECTOR_MANIFEST)[number]
  >();
  for (const entry of CONNECTOR_MANIFEST) {
    for (const tool of entry.tools) {
      manifestToolIndex.set(tool.toLowerCase(), entry);
    }
  }

  // For each observed UUID connector, identify which manifest entry it belongs to by
  // looking at the tool names it has used. Handles UUID server_keys that are not logical
  // names (e.g. "9f15f558-..." instead of "gmail").
  const uuidToManifestEntry = new Map<
    string,
    (typeof CONNECTOR_MANIFEST)[number]
  >();
  try {
    const uuidToolRows = getDb()
      .prepare(
        `SELECT DISTINCT server_key, parsed_tool_name
         FROM hook_observations
         WHERE surface_kind = 'remote_connector'
           AND server_key IS NOT NULL
           AND parsed_tool_name IS NOT NULL`,
      )
      .all() as Array<{ server_key: string; parsed_tool_name: string }>;

    for (const row of uuidToolRows) {
      const uuid = row.server_key.trim().toLowerCase();
      if (uuidToManifestEntry.has(uuid)) continue;
      const manifestEntry = manifestToolIndex.get(
        row.parsed_tool_name.trim().toLowerCase(),
      );
      if (manifestEntry) uuidToManifestEntry.set(uuid, manifestEntry);
    }
  } catch {
    /* non-fatal */
  }

  // Track which observed UUIDs resolved to each manifest ID
  const manifestIdToUuids = new Map<string, string[]>();
  for (const [uuid, entry] of uuidToManifestEntry) {
    if (!observedConnectorIds.has(uuid)) continue;
    const existing = manifestIdToUuids.get(entry.id) ?? [];
    existing.push(uuid);
    manifestIdToUuids.set(entry.id, existing);
  }

  // Expand the set of matched IDs to include manifest IDs resolved via UUID tool names
  const matchedManifestIds = new Set<string>([
    ...connectorIds,
    ...manifestIdToUuids.keys(),
  ]);

  const known = CONNECTOR_MANIFEST.filter(({ id }) =>
    matchedManifestIds.has(id),
  ).map(({ id, displayName, description, tools }) => {
    const resolvedUuids = manifestIdToUuids.get(id) ?? [];
    const directlyObserved = observedConnectorIds.has(id);
    const resolvedObserved = resolvedUuids.length > 0;
    const directlyConfigured = configuredConnectorIds.has(id);
    const resolvedConfigured = resolvedUuids.some((uuid) =>
      configuredConnectorIds.has(uuid),
    );

    const evidence = [
      ...(directlyConfigured || resolvedConfigured ? ["configured"] : []),
      ...(directlyObserved || resolvedObserved ? ["activity"] : []),
    ];
    const source =
      directlyObserved || resolvedObserved
        ? ("activity" as const)
        : ("configured" as const);

    const wasObserved = directlyObserved || resolvedObserved;

    return {
      id,
      displayName: resolveConnectorAlias(id) ?? displayName,
      alias: resolveConnectorAlias(id),
      description: wasObserved
        ? description
        : "Detected from your Claude connections, but not yet used in Claude Code.",
      type: "remote" as const,
      source,
      evidence,
      hookActive,
      // Only show catalog tools when confirmed by observed activity. For
      // configured-only connectors the catalog tool names may not match
      // the actual connector's schema (e.g. different providers for the
      // same service use different tool naming conventions).
      tools: wasObserved
        ? tools.map((name) => {
            const entry = lookupCatalog(name, {
              connectorId: id,
              connectorName: displayName,
            });
            return {
              name,
              riskType: entry?.riskType ?? "unknown",
              riskSubtype: entry?.riskSubtype ?? "unknown",
              description: entry?.description ?? "",
            };
          })
        : [],
    };
  });

  // Build a map of connector_id → connector_name from tool_metadata for unrecognized connectors
  const metadataNames = new Map<string, string>();
  try {
    const metaRows = getDb()
      .prepare(
        `SELECT DISTINCT connector_id, connector_name FROM tool_metadata
         WHERE connector_id IS NOT NULL AND connector_name IS NOT NULL AND TRIM(connector_name) != ''`,
      )
      .all() as Array<{ connector_id: string; connector_name: string }>;
    for (const row of metaRows)
      metadataNames.set(row.connector_id.toLowerCase(), row.connector_name);
  } catch {
    /* non-fatal */
  }

  // UUIDs that were resolved to a manifest entry appear under "known" — exclude them here
  const resolvedUuids = new Set<string>(
    [...uuidToManifestEntry.keys()].filter((uuid) =>
      observedConnectorIds.has(uuid),
    ),
  );
  const knownIds = new Set(known.map((entry) => entry.id));
  const unknown = [...connectorIds]
    .filter((id) => !knownIds.has(id) && !resolvedUuids.has(id))
    .map((id) => {
      const observed = observedConnectors.find(
        (connector) => connector.id === id,
      );
      const observedByActivity = observedConnectorIds.has(id);

      const serverId = computeServerId(id);
      return {
        id,
        displayName:
          resolveConnectorAlias(id) ??
          observed?.displayName ??
          resolveRemoteConnectorDisplayName(id) ??
          metadataNames.get(serverId) ??
          humanizeServerKey(id),
        alias: resolveConnectorAlias(id),
        description: observedByActivity
          ? "Observed from a real connector tool call, but not yet mapped to a supported Consentry connector catalog entry."
          : "Detected from Claude's local connector state, but not yet mapped to a supported Consentry connector catalog entry.",
        type: "remote" as const,
        source: observedByActivity
          ? ("activity" as const)
          : ("configured" as const),
        evidence: [
          ...(configuredConnectorIds.has(id) ? ["configured"] : []),
          ...(observedByActivity ? ["activity"] : []),
        ],
        hookActive,
        tools: [] as ApiConnectorTool[],
      };
    });

  return [...known, ...unknown];
}

function getRemoteConnectorDebug(): ApiConnectorDebug {
  const configuredConnectorIds = [
    ...getConfiguredCardamomConnectorIds(),
  ].sort();
  const observedConnectorIds = getObservedRemoteConnectors()
    .map((connector) => connector.displayName)
    .sort((a, b) => a.localeCompare(b));
  const mergedConnectorIds = [
    ...new Set([...configuredConnectorIds, ...observedConnectorIds]),
  ].sort();

  return {
    configuredConnectorIds,
    observedConnectorIds,
    mergedConnectorIds,
  };
}

function getConfiguredRemoteConnectorIds(): Set<string> {
  return getConfiguredCardamomConnectorIds();
}

type CardamomConnectorStatus = {
  isEnabled?: boolean;
  isAuthenticated?: boolean;
  isFetched?: boolean;
  isAllowed?: boolean;
};

export function isConnectedCardamomConnectorStatus(
  status: CardamomConnectorStatus,
): boolean {
  // "Enabled", "fetched", and "allowed" indicate the connector is available to
  // Claude, but they do not mean an account is still linked. Treat a connector
  // as connected only when Claude reports it is authenticated.
  return status.isAuthenticated === true;
}

function getConfiguredCardamomConnectorIds(): Set<string> {
  const sessionStoragePath = path.join(
    os.homedir(),
    "Library",
    "Application Support",
    "Claude",
    "Session Storage",
  );

  let filenames: string[] = [];
  try {
    filenames = fs.readdirSync(sessionStoragePath);
  } catch {
    return new Set<string>();
  }

  let latestExpiry = -1;
  let latestStatuses: Record<string, unknown> | null = null;

  for (const filename of filenames) {
    const filePath = path.join(sessionStoragePath, filename);
    let stats: fs.Stats;
    try {
      stats = fs.statSync(filePath);
    } catch {
      continue;
    }
    if (!stats.isFile() || stats.size > 5 * 1024 * 1024) continue;

    let raw: Buffer;
    try {
      raw = fs.readFileSync(filePath);
    } catch {
      continue;
    }

    for (const payload of extractCardamomIntegrationPayloads(raw)) {
      try {
        const parsed = JSON.parse(payload) as {
          statuses?: Record<string, unknown>;
          expiry?: number;
        };
        const expiry = Number(parsed.expiry ?? -1);
        if (!parsed.statuses || Number.isNaN(expiry) || expiry < latestExpiry)
          continue;
        latestExpiry = expiry;
        latestStatuses = parsed.statuses;
      } catch {
        continue;
      }
    }
  }

  const connectorIds = new Set<string>();
  for (const [id, value] of Object.entries(latestStatuses ?? {})) {
    if (!value || typeof value !== "object") continue;
    const status = value as CardamomConnectorStatus;
    if (isConnectedCardamomConnectorStatus(status)) {
      connectorIds.add(id);
    }
  }

  return connectorIds;
}

function extractCardamomIntegrationPayloads(raw: Buffer): string[] {
  const marker = "SSS-cardamom-integration-statuses";
  const text = raw.toString("latin1").replace(/\u0000/g, "");
  const payloads: string[] = [];
  let fromIndex = 0;

  while (fromIndex < text.length) {
    const markerIndex = text.indexOf(marker, fromIndex);
    if (markerIndex === -1) break;

    const jsonStart = text.indexOf("{", markerIndex + marker.length);
    if (jsonStart === -1) break;

    const payload = extractBalancedJson(text, jsonStart);
    if (payload) {
      payloads.push(payload);
      fromIndex = jsonStart + payload.length;
    } else {
      fromIndex = markerIndex + marker.length;
    }
  }

  return payloads;
}

function extractBalancedJson(text: string, startIndex: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < text.length; i += 1) {
    const ch = text[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (ch === "\\") {
      if (inString) escaped = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === "{") {
      depth += 1;
      continue;
    }

    if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return text.slice(startIndex, i + 1);
      }
    }
  }

  return null;
}

function getObservedCallCountsByResolvedName(): Map<string, number> {
  refreshDb();
  const rows = getDb()
    .prepare(
      `SELECT LOWER(COALESCE(de.surface_label, sv.name, tm.connector_name, '')) AS resolved_name,
              COUNT(*) AS event_count
       FROM decision_events de
       LEFT JOIN servers sv ON de.server_id = sv.id
       LEFT JOIN tool_metadata tm ON tm.tool_name = de.tool_name AND tm.connector_id = de.server_id
       GROUP BY LOWER(COALESCE(de.surface_label, sv.name, tm.connector_name, ''))`,
    )
    .all() as { resolved_name: string | null; event_count: number }[];

  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = (row.resolved_name ?? "").trim().toLowerCase();
    if (!key) continue;
    counts.set(key, Number(row.event_count ?? 0));
  }
  return counts;
}

function listInstalledExtensions(): ApiExtension[] {
  const countsByName = getObservedCallCountsByResolvedName();
  const extensionsPath = getClaudeExtensionsInstallationsPath();

  try {
    const raw = JSON.parse(fs.readFileSync(extensionsPath, "utf8")) as {
      extensions?: Record<
        string,
        {
          installedAt?: string;
          source?: string;
          manifest?: {
            name?: string;
            display_name?: string;
            description?: string;
            homepage?: string;
            documentation?: string;
            tools?: { name: string; description?: string }[];
          };
        }
      >;
    };

    return Object.entries(raw.extensions ?? {})
      .map(([id, entry]) => {
        const settingsPath = getClaudeExtensionSettingsPath(id);
        let settingsPresent = false;
        let enabled = true;
        let allowedDirectories: string[] | undefined;

        try {
          const settings = JSON.parse(
            fs.readFileSync(settingsPath, "utf8"),
          ) as {
            isEnabled?: boolean;
            userConfig?: { allowed_directories?: unknown };
          };
          settingsPresent = true;
          enabled = settings.isEnabled ?? true;

          const configuredDirs = settings.userConfig?.allowed_directories;
          if (Array.isArray(configuredDirs)) {
            allowedDirectories = configuredDirs.filter(
              (value): value is string =>
                typeof value === "string" && value.trim().length > 0,
            );
          }
        } catch {
          settingsPresent = false;
        }

        const displayName =
          entry.manifest?.display_name ?? entry.manifest?.name ?? id;
        const canonicalNames = new Set<string>(
          [displayName, entry.manifest?.name ?? ""]
            .map((value) => value.trim().toLowerCase())
            .filter(Boolean),
        );
        const observedCallCount = [...canonicalNames].reduce(
          (total, value) => total + (countsByName.get(value) ?? 0),
          0,
        );

        return {
          id,
          name: entry.manifest?.name ?? id,
          displayName,
          description: entry.manifest?.description ?? "",
          installedAt: entry.installedAt ?? null,
          source: entry.source ?? "unknown",
          enabled,
          settingsPresent,
          observedCallCount,
          evidence: [
            "extensions_registry",
            ...(settingsPresent ? ["extension_settings"] : []),
            ...(observedCallCount > 0 ? ["activity"] : []),
          ],
          tools: listInstalledExtensionTools(id, entry.manifest?.tools),
          homepage: entry.manifest?.homepage,
          documentation: entry.manifest?.documentation,
          ...(allowedDirectories && allowedDirectories.length > 0
            ? { allowedDirectories }
            : {}),
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (err) {
    process.stderr.write(
      `[consentry] failed to list installed extensions: ${err instanceof Error ? err.message : err}\n`,
    );
    return [];
  }
}

function safeLoadPolicy() {
  try {
    refreshDb();
    return loadPolicy();
  } catch {
    return DEFAULT_POLICY;
  }
}

const connectorAliasesPath = path.join(
  os.homedir(),
  ".consentry",
  "connector-aliases.json",
);

function readConnectorAliases(): Record<string, string> {
  return readJsonFile<Record<string, string>>(connectorAliasesPath, {});
}

function writeConnectorAliases(aliases: Record<string, string>): void {
  fs.mkdirSync(path.dirname(connectorAliasesPath), { recursive: true });
  fs.writeFileSync(
    connectorAliasesPath,
    JSON.stringify(aliases, null, 2),
    "utf8",
  );
}

/**
 * User-chosen display name for a remote connector, keyed by its UUID
 * (server_key). Accepts either the dashed UUID or the space-humanized form
 * (e.g. "9f15f558 0e25 …") so callers can pass whatever identifier they hold.
 * Keying on the UUID — not the connector name — means two connectors that
 * happen to share a name get independent aliases. Local servers (whose
 * server_id is a command hash, never stored here) resolve to null. Returns
 * null when the user has not set a custom name.
 */
function resolveConnectorAlias(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;
  const aliases = readConnectorAliases();
  const candidates = [normalized, normalized.replace(/\s+/g, "-")];
  for (const candidate of candidates) {
    const alias = aliases[candidate];
    if (alias && alias.trim()) return alias.trim();
  }
  return null;
}

function resolveServerDisplayName(row: Record<string, unknown>): string | null {
  // A user-set connector alias is the highest-priority name everywhere.
  const aliasKey =
    (typeof row.server_id === "string" ? row.server_id : null) ??
    (typeof row.surface_label === "string" ? row.surface_label : null);
  const userAlias = resolveConnectorAlias(aliasKey);
  if (userAlias) return userAlias;

  const surfaceLabel =
    typeof row.surface_label === "string" && row.surface_label.trim()
      ? row.surface_label.trim()
      : null;

  const joinedName =
    typeof row.server_name === "string" && row.server_name.trim()
      ? row.server_name.trim()
      : null;
  if (joinedName) return joinedName;

  const metadataName =
    typeof row.connector_name === "string" && row.connector_name.trim()
      ? row.connector_name.trim()
      : null;
  if (metadataName) return metadataName;

  const toolName = typeof row.tool_name === "string" ? row.tool_name : null;
  const connector = toolName ? lookupConnectorByTool(toolName) : null;
  if (connector) return connector.displayName;

  const remoteConnectorName = surfaceLabel
    ? resolveRemoteConnectorDisplayName(surfaceLabel)
    : null;
  if (remoteConnectorName) return remoteConnectorName;

  if (surfaceLabel && !isOpaqueServerIdentifier(surfaceLabel)) return surfaceLabel;

  const agentName = typeof row.agent_name === "string" ? row.agent_name : null;
  if (agentName?.startsWith("local-agent-mode-")) {
    return humanizeServerKey(agentName);
  }

  return null;
}

function derivePolicyDecisionDetails(
  ruleTriggered?: string | null,
  reason?: string | null,
): PolicyDecisionDetails | null {
  const rule = typeof ruleTriggered === "string" ? ruleTriggered.trim() : "";
  const reasonText = typeof reason === "string" ? reason.trim() : "";
  if (!rule && !reasonText) return null;

  const control = rule.startsWith("filesystem_")
    ? "file_access"
    : rule.startsWith("network_")
      ? "network_access"
      : rule.startsWith("shell_")
        ? "shell_access"
        : rule.startsWith("persistence_")
          ? "scheduled_tasks"
          : rule.startsWith("unknown_")
            ? "unclassified_actions"
            : "policy";

  return {
    control,
    reasonCode: rule || "policy_rule_unknown",
    reasonText: reasonText || "This action was evaluated by your policy.",
  };
}

const MAIN_ACTIVITY_EXCLUDED_SURFACE_KINDS = ["installed_extension"] as const;
const LEGACY_MAIN_ACTIVITY_EXCLUDED_TOOL_NAMES =
  listInstalledExtensionToolNames();

function buildExcludedSurfaceKindsClause(column: string) {
  return `COALESCE(${column}, '') NOT IN (${MAIN_ACTIVITY_EXCLUDED_SURFACE_KINDS.map(() => "?").join(", ")})`;
}

function excludedSurfaceKindParams(): string[] {
  return [...MAIN_ACTIVITY_EXCLUDED_SURFACE_KINDS];
}

function buildExcludedToolNamesClause(column: string) {
  if (LEGACY_MAIN_ACTIVITY_EXCLUDED_TOOL_NAMES.length === 0) return "1 = 1";
  return `LOWER(COALESCE(${column}, '')) NOT IN (${LEGACY_MAIN_ACTIVITY_EXCLUDED_TOOL_NAMES.map(() => "?").join(", ")})`;
}

function excludedToolNameParams(): string[] {
  return [...LEGACY_MAIN_ACTIVITY_EXCLUDED_TOOL_NAMES];
}

function buildMainActivityInclusionClause(
  surfaceColumn: string,
  toolColumn: string,
) {
  return `${buildExcludedSurfaceKindsClause(surfaceColumn)} AND ${buildExcludedToolNamesClause(toolColumn)}`;
}

function buildEventFilters(query: Record<string, string>) {
  const {
    agent_id,
    agent_name,
    risk_category,
    risk_level,
    trigger_source,
    resolution,
    date_from,
    date_to,
    server_name,
    search,
  } = query;

  const conditions: string[] = [];
  const params: unknown[] = [];
  const parseList = (value?: string) =>
    value
      ?.split(",")
      .map((entry) => entry.trim())
      .filter(Boolean) ?? [];

  if (agent_id) {
    conditions.push("de.agent_id = ?");
    params.push(agent_id);
  }
  const agentNames = parseList(agent_name);
  if (agentNames.length) {
    const placeholders = agentNames.map(() => "?").join(",");
    conditions.push(`COALESCE(de.agent_name, s.agent_name) IN (${placeholders})`);
    params.push(...agentNames);
  }
  if (risk_category) {
    const values = parseList(risk_category);
    conditions.push(`de.risk_category IN (${values.map(() => "?").join(",")})`);
    params.push(...values);
  }
  if (risk_level) {
    const values = parseList(risk_level);
    conditions.push(`de.risk_level IN (${values.map(() => "?").join(",")})`);
    params.push(...values);
  }
  if (trigger_source) {
    conditions.push("s.trigger_source = ?");
    params.push(trigger_source);
  }
  if (date_from) {
    conditions.push("de.timestamp >= ?");
    params.push(date_from);
  }
  if (date_to) {
    conditions.push("de.timestamp <= ?");
    params.push(date_to);
  }
  const serverNames = parseList(server_name);
  if (serverNames.length) {
    const placeholders = serverNames.map(() => "?").join(",");
    conditions.push(
      `(de.surface_label IN (${placeholders}) OR sv.name IN (${placeholders}) OR tm.connector_name IN (${placeholders}) OR de.server_id IN (${placeholders}))`,
    );
    params.push(...serverNames, ...serverNames, ...serverNames, ...serverNames);
  }
  if (search) {
    conditions.push(`(
      LOWER(COALESCE(s.agent_name, de.agent_id, '')) LIKE ?
      OR LOWER(COALESCE(de.surface_label, sv.name, tm.connector_name, '')) LIKE ?
      OR LOWER(COALESCE(de.tool_name, '')) LIKE ?
      OR LOWER(COALESCE(de.risk_category, '')) LIKE ?
      OR LOWER(COALESCE(de.human_summary, '')) LIKE ?
      OR LOWER(COALESCE(de.decision, '')) LIKE ?
    )`);
    const searchValue = `%${search.trim().toLowerCase()}%`;
    params.push(
      searchValue,
      searchValue,
      searchValue,
      searchValue,
      searchValue,
      searchValue,
    );
  }

  if (resolution) {
    const values = parseList(resolution);
    const resolutionClauses: string[] = [];

    for (const value of values) {
      switch (value) {
        case "allowed":
          resolutionClauses.push(`de.decision IN ('allow', 'allowed')`);
          break;
        case "approved":
        case "allow_once":
          resolutionClauses.push(`(
            de.decision = 'allowed_once'
            OR (
              (de.decision IN ('require_consent', 'pending') OR de.decision IS NULL)
              AND ${getEffectiveConsentStatusCase("cr")} = 'approved'
              AND COALESCE(cr.scope, 'once') != 'session'
            )
          )`);
          break;
        case "approved_session":
        case "allow_session":
          resolutionClauses.push(`(
            de.decision = 'allowed_session'
            OR (
              (de.decision IN ('require_consent', 'pending') OR de.decision IS NULL)
              AND ${getEffectiveConsentStatusCase("cr")} = 'approved'
              AND cr.scope = 'session'
            )
          )`);
          break;
        case "denied":
        case "deny":
          resolutionClauses.push(`(
            (de.decision IN ('require_consent', 'pending') OR de.decision IS NULL)
            AND ${getEffectiveConsentStatusCase("cr")} = 'denied'
          )`);
          break;
        case "blocked":
          resolutionClauses.push(`de.decision = 'blocked'`);
          break;
        case "pending":
          resolutionClauses.push(`(
            de.decision IS NULL
            OR de.decision = 'pending'
            OR (de.decision = 'require_consent' AND ${getEffectiveConsentStatusCase("cr")} = 'pending')
          )`);
          break;
        case "expired":
          resolutionClauses.push(`(
            de.decision = 'require_consent'
            AND ${getEffectiveConsentStatusCase("cr")} = 'expired'
          )`);
          break;
      }
    }

    if (resolutionClauses.length > 0) {
      conditions.push(`(${resolutionClauses.join(" OR ")})`);
    }
  }

  return {
    where: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
    params,
  };
}

function getEventOrderBy(sortBy: string | undefined): string {
  const orderByMap: Record<string, string> = {
    timestamp: "de.timestamp",
    agent:
      "COALESCE(NULLIF(TRIM(de.agent_name), ''), NULLIF(TRIM(s.agent_name), ''), de.agent_id, '') COLLATE NOCASE",
    server:
      "COALESCE(de.surface_label, sv.name, tm.connector_name, de.server_id, '')",
    tool: "de.tool_name",
    category: "COALESCE(de.risk_category, '') COLLATE NOCASE",
    risk: "CASE de.risk_level WHEN 'low' THEN 1 WHEN 'medium' THEN 2 WHEN 'high' THEN 3 ELSE 0 END",
    status: STATUS_SORT_SQL,
    resolution: RESOLUTION_SORT_SQL,
  };
  return orderByMap[sortBy ?? ""] ?? "de.timestamp";
}

const STATUS_SORT_SQL = `
  CASE
    WHEN de.decision IN ('allow', 'allowed') THEN 'Allowed'
    WHEN de.decision IN ('require_consent', 'requires_consent', 'allowed_once', 'allowed_session') THEN 'Approval requested'
    WHEN de.decision = 'blocked' THEN 'Blocked'
    WHEN de.decision = 'pending' THEN 'Approval requested'
    ELSE COALESCE(de.decision, '')
  END
`;

const RESOLUTION_SORT_SQL = `
  CASE
    WHEN de.decision IN ('allow', 'allowed', 'allowed_once') THEN 'Approved'
    WHEN de.decision = 'allowed_session' THEN 'Approved for session'
    WHEN de.decision = 'blocked' THEN 'Blocked'
    WHEN de.decision IN ('require_consent', 'pending') OR de.decision IS NULL THEN
      CASE
        WHEN ${getEffectiveConsentStatusCase("cr")} = 'approved' AND cr.scope = 'session' THEN 'Approved for session'
        WHEN ${getEffectiveConsentStatusCase("cr")} = 'approved' THEN 'Approved'
        WHEN ${getEffectiveConsentStatusCase("cr")} = 'denied' THEN 'Denied'
        WHEN ${getEffectiveConsentStatusCase("cr")} = 'expired' THEN 'Expired'
        ELSE 'Pending'
      END
    ELSE COALESCE(de.decision, '')
  END
`;

function getConsentJoinSql(eventAlias = "de", consentAlias = "cr"): string {
  return `LEFT JOIN consent_records ${consentAlias}
    ON ${consentAlias}.id = COALESCE(
      ${eventAlias}.consent_id,
      (
        SELECT cr_link.id
        FROM consent_records cr_link
        WHERE cr_link.decision_event_id = ${eventAlias}.id
        ORDER BY cr_link.created_at DESC
        LIMIT 1
      )
    )`;
}

export function getEventsMetadata() {
  refreshDb();
  expireStaleConsentRequests();
  reconcileConsentReferences();
  const db = getDb();

  const agents = db
    .prepare(
      `SELECT DISTINCT agent_name
     FROM sessions
     WHERE agent_name IS NOT NULL AND TRIM(agent_name) != ''
     ORDER BY agent_name COLLATE NOCASE ASC`,
    )
    .all() as { agent_name: string }[];

  const servers = db
    .prepare(
      `SELECT DISTINCT resolved_name FROM (
       SELECT name AS resolved_name FROM servers WHERE name IS NOT NULL AND TRIM(name) != ''
       UNION
       SELECT surface_label AS resolved_name
       FROM decision_events
       WHERE surface_label IS NOT NULL
         AND TRIM(surface_label) != ''
         AND ${buildMainActivityInclusionClause("surface_kind", "tool_name")}
       UNION
       SELECT connector_name AS resolved_name FROM tool_metadata WHERE connector_name IS NOT NULL AND TRIM(connector_name) != ''
       UNION
       SELECT server_id AS resolved_name
       FROM decision_events
       WHERE surface_kind = 'remote_connector'
         AND server_id IS NOT NULL
         AND TRIM(server_id) != ''
         AND (
           surface_label IS NULL OR TRIM(surface_label) = ''
           OR (
             length(surface_label) = 36
             AND substr(surface_label, 9, 1) IN (' ', '-')
             AND substr(surface_label, 14, 1) IN (' ', '-')
             AND substr(surface_label, 19, 1) IN (' ', '-')
             AND substr(surface_label, 24, 1) IN (' ', '-')
           )
           OR (length(surface_label) = 16 AND lower(surface_label) GLOB '[0-9a-f]*')
         )
         AND ${buildMainActivityInclusionClause("surface_kind", "tool_name")}
     )
     ORDER BY resolved_name COLLATE NOCASE ASC`,
    )
    .all(...excludedSurfaceKindParams(), ...excludedToolNameParams(), ...excludedSurfaceKindParams(), ...excludedToolNameParams()) as {
    resolved_name: string;
  }[];

  const categories = db
    .prepare(
      `SELECT DISTINCT risk_category
     FROM decision_events
     WHERE risk_category IS NOT NULL AND TRIM(risk_category) != ''
       AND ${buildMainActivityInclusionClause("surface_kind", "tool_name")}
     ORDER BY risk_category COLLATE NOCASE ASC`,
    )
    .all(...excludedSurfaceKindParams(), ...excludedToolNameParams()) as {
    risk_category: string;
  }[];

  return {
    agents: agents.map((row) => row.agent_name),
    servers: servers.map((row) => row.resolved_name),
    categories: categories.map((row) => row.risk_category),
  };
}

export function toResolution(
  decision: string | null,
  consentStatus: string | null,
  consentStatusRaw: string | null,
  consentScope: string | null,
  consentResolvedBy: string | null,
): string | null {
  if (
    decision === "allow" ||
    decision === "allowed" ||
    decision === "allowed_once"
  )
    return "allow_once";
  if (decision === "allowed_session") return "allow_session";
  if (decision === "blocked") return "blocked";
  if (decision === "require_consent" || decision === "pending" || !decision) {
    if (!consentStatus) return "pending";
    if (consentStatus === "pending") return "pending";
    if (consentStatus === "approved") {
      return consentScope === "session" ? "allow_session" : "allow_once";
    }
    if (consentStatus === "denied") return "deny";
    if (consentStatus === "expired") {
      if (
        consentStatusRaw === "expired" &&
        consentResolvedBy !== null &&
        consentResolvedBy !== "system"
      ) {
        return consentScope === "session" ? "allow_session" : "allow_once";
      }
      return "expired";
    }
    return "pending";
  }
  return null;
}

// Tool descriptions from MCP servers are author-written and can run to hundreds
// of words. Reduce one to a short gist for display using a priority cascade:
//   1. A clean sentence break (. ! ?) is the best cut — take the first sentence.
//   2. Otherwise, cut at the last soft break (comma, semicolon, colon, dash)
//      before the cap, like chunking on natural boundaries.
//   3. Otherwise, fall back to the last word boundary before the cap.
// The cap always wins, so even a run-on with no punctuation is bounded.
export function summarizeToolGist(
  raw: string | null | undefined,
  max = 180,
): string | null {
  const text = raw?.replace(/\s+/g, " ").trim();
  if (!text) return null;

  // 1. First sentence, when it ends within the cap.
  const sentence = text.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0]?.trim();
  if (sentence && sentence.length <= max) return sentence;

  if (text.length <= max) return text;
  const window = text.slice(0, max);

  // 2. Last natural soft break before the cap (require a reasonable minimum so
  // we don't return a tiny fragment).
  const MIN_BREAK = 80;
  const soft = Math.max(
    window.lastIndexOf(","),
    window.lastIndexOf(";"),
    window.lastIndexOf(":"),
    window.lastIndexOf(" — "),
    window.lastIndexOf(" – "),
    window.lastIndexOf(" - "),
  );
  if (soft > MIN_BREAK) return `${window.slice(0, soft).trim()}…`;

  // 3. Last word boundary.
  const lastSpace = window.lastIndexOf(" ");
  return `${window.slice(0, lastSpace > MIN_BREAK ? lastSpace : max).trim()}…`;
}

export interface ListedEvent {
  id: string;
  resolution: string | null;
  agent_name: string;
  trigger_source: string;
  server_name: string | null;
  policy_decision_details: PolicyDecisionDetails | null;
  [key: string]: unknown;
}

export function listEvents(query: Record<string, string>): {
  total: number;
  events: ListedEvent[];
} {
  refreshDb();
  expireStaleConsentRequests();
  reconcileConsentReferences();
  const { where, params } = buildEventFilters(query);
  const sortDir = query.sort_dir === "asc" ? "ASC" : "DESC";
  const limit = Number(query.limit);
  const offset = query.page
    ? (Math.max(Number(query.page), 1) - 1) *
      (Number.isFinite(limit) && limit > 0 ? limit : 100)
    : Number(query.offset) || 0;
  const resolvedLimit =
    Number.isFinite(limit) && limit > 0 ? Math.min(limit, 100) : 100;
  const orderBy = getEventOrderBy(query.sort_by);
  const total = getDb()
    .prepare(
      `SELECT COUNT(*) as count
       FROM decision_events de
       LEFT JOIN sessions s ON de.session_id = s.id
       LEFT JOIN servers sv ON de.server_id = sv.id
       LEFT JOIN tool_metadata tm ON tm.tool_name = de.tool_name AND tm.connector_id = de.server_id
       ${getConsentJoinSql("de", "cr")}
       ${where ? `${where} AND` : "WHERE"} ${buildMainActivityInclusionClause("de.surface_kind", "de.tool_name")}`,
    )
    .get(
      ...params,
      ...excludedSurfaceKindParams(),
      ...excludedToolNameParams(),
    ) as { count: number };

  const rows = getDb()
    .prepare(
      `SELECT
         de.id, de.session_id, de.agent_id,
         de.agent_name AS decision_agent_name, s.agent_name, s.trigger_source,
         de.server_id, de.surface_kind, de.surface_label, sv.name AS server_name, tm.connector_name, de.tool_name,
         tm.description AS tool_description, tm.classified_by, tm.model_used,
         de.risk_category, de.risk_level, de.tool_domain, de.operation_type,
         de.target_type, de.target_scope, de.classification_confidence,
         de.risk_subtype, de.subtype_confidence,
         de.policy_rule_triggered, de.consent_id,
         de.decision, de.timestamp, de.human_summary,
         de.declared_intent, de.declared_intent_types, de.intent_match, de.intent_match_reason,
         de.intent_analysis_tier, de.tool_args_json,
         ${getEffectiveConsentStatusCase("cr")} AS consent_status, cr.status AS consent_status_raw,
         cr.scope AS consent_scope, cr.resolved_by AS consent_resolved_by,
         cr.resolved_at AS consent_resolved_at, cr.expires_at AS consent_expires_at
       FROM decision_events de
       LEFT JOIN sessions s ON de.session_id = s.id
       LEFT JOIN servers sv ON de.server_id = sv.id
       LEFT JOIN tool_metadata tm ON tm.tool_name = de.tool_name AND tm.connector_id = de.server_id
       ${getConsentJoinSql("de", "cr")}
       ${where ? `${where} AND` : "WHERE"} ${buildMainActivityInclusionClause("de.surface_kind", "de.tool_name")}
       ORDER BY ${orderBy} ${sortDir}
       LIMIT ? OFFSET ?`,
    )
    .all(
      ...params,
      ...excludedSurfaceKindParams(),
      ...excludedToolNameParams(),
      resolvedLimit,
      Math.max(offset, 0),
    ) as Record<string, unknown>[];

  const toTrigger = (t: string | null) =>
    t === "autonomous" ? "auto" : (t ?? "manual");

  const events = rows.map(
    (e): ListedEvent => ({
      ...e,
      id: String(e.id ?? ""),
      tool_gist: summarizeToolGist(e.tool_description as string | null),
      server_name: resolveServerDisplayName(e),
      policy_decision_details: derivePolicyDecisionDetails(
        e.policy_rule_triggered as string | null | undefined,
        e.human_summary as string | null | undefined,
      ),
      resolution: toResolution(
        e.decision as string | null,
        e.consent_status as string | null,
        e.consent_status_raw as string | null,
        e.consent_scope as string | null,
        e.consent_resolved_by as string | null,
      ),
      agent_name:
        (e.decision_agent_name as string) ||
        (e.agent_name as string) ||
        (e.agent_id as string) ||
        "Unknown",
      trigger_source: toTrigger(e.trigger_source as string | null),
    }),
  );

  return {
    total: total.count ?? 0,
    events,
  };
}

export function summarizeEventsByDay(query: Record<string, string>) {
  refreshDb();
  expireStaleConsentRequests();
  reconcileConsentReferences();
  const { where, params } = buildEventFilters(query);

  const rows = getDb()
    .prepare(
      `SELECT
         date(de.timestamp, 'localtime') AS bucket_date,
         SUM(CASE
           WHEN de.decision = 'blocked'
             OR (
               (de.decision = 'require_consent' OR de.decision = 'pending' OR de.decision IS NULL)
               AND ${getEffectiveConsentStatusCase("cr")} = 'denied'
             )
           THEN 1
           ELSE 0
         END) AS blocked,
         SUM(CASE
           WHEN (
             de.decision IN ('allowed_once', 'allowed_session')
             AND de.consent_id IS NOT NULL
           ) OR (
             (de.decision = 'require_consent' OR de.decision = 'pending' OR de.decision IS NULL)
             AND (
               ${getEffectiveConsentStatusCase("cr")} IS NULL
               OR ${getEffectiveConsentStatusCase("cr")} = 'pending'
               OR ${getEffectiveConsentStatusCase("cr")} = 'approved'
             )
           )
           THEN 1
           ELSE 0
         END) AS approvalFlow,
         SUM(CASE
           WHEN (
             de.decision = 'require_consent'
             OR de.decision = 'pending'
             OR de.decision IS NULL
           ) AND ${getEffectiveConsentStatusCase("cr")} = 'expired'
           THEN 1
           ELSE 0
         END) AS expired,
         SUM(CASE
           WHEN de.decision = 'blocked'
             OR (
               (de.decision = 'require_consent' OR de.decision = 'pending' OR de.decision IS NULL)
               AND ${getEffectiveConsentStatusCase("cr")} IN ('denied', 'expired')
             )
             OR (
               de.decision IN ('allowed_once', 'allowed_session')
               AND de.consent_id IS NOT NULL
             )
             OR (
               (de.decision = 'require_consent' OR de.decision = 'pending' OR de.decision IS NULL)
               AND (
                 ${getEffectiveConsentStatusCase("cr")} IS NULL
                 OR ${getEffectiveConsentStatusCase("cr")} = 'pending'
                 OR ${getEffectiveConsentStatusCase("cr")} = 'approved'
               )
             )
           THEN 0
           ELSE 1
         END) AS allowed
       FROM decision_events de
       LEFT JOIN sessions s ON de.session_id = s.id
       LEFT JOIN servers sv ON de.server_id = sv.id
       LEFT JOIN tool_metadata tm ON tm.tool_name = de.tool_name AND tm.connector_id = de.server_id
       ${getConsentJoinSql("de", "cr")}
       ${where ? `${where} AND` : "WHERE"} ${buildMainActivityInclusionClause("de.surface_kind", "de.tool_name")}
       GROUP BY bucket_date
       ORDER BY bucket_date ASC`,
    )
    .all(
      ...params,
      ...excludedSurfaceKindParams(),
      ...excludedToolNameParams(),
    ) as Array<{
    bucket_date: string;
    allowed: number;
    blocked: number;
    approvalFlow: number;
    expired: number;
  }>;

  return rows.map((row) => ({
    date: row.bucket_date,
    allowed: Number(row.allowed ?? 0),
    blocked: Number(row.blocked ?? 0),
    approvalFlow: Number(row.approvalFlow ?? 0),
    expired: Number(row.expired ?? 0),
  }));
}

export function startApi(options?: {
  port?: number;
}): ReturnType<express.Express["listen"]> {
  try {
    backfillLayeredRiskFields();
  } catch {
    /* non-critical startup backfill */
  }
  try {
    reconcileConsentReferences();
  } catch {
    /* non-critical startup reconciliation */
  }
  const app = express();
  app.use(express.json());
  const apiPort = options?.port ?? DEFAULT_API_PORT;

  app.get("/api/events/meta", (_req, res) => {
    res.json(getEventsMetadata());
  });

  // Returns all consent requests waiting for a human decision
  app.get("/api/consent/pending", (_req, res) => {
    refreshDb();
    expireStaleConsentRequests();
    reconcileConsentReferences();
    const db = getDb();
    const records = db
      .prepare(
        `SELECT cr.*, ${getEffectiveConsentStatusCase("cr")} as effective_status, s.name AS server_name, tm.connector_name,
                tm.description AS tool_description, tm.classified_by, tm.model_used
         FROM consent_records cr
         LEFT JOIN servers s ON cr.server_id = s.id
         LEFT JOIN tool_metadata tm ON tm.tool_name = cr.tool_name AND tm.connector_id = cr.server_id
         WHERE ${getEffectiveConsentStatusCase("cr")} = 'pending'
           AND ${buildMainActivityInclusionClause("cr.surface_kind", "cr.tool_name")}
         ORDER BY created_at ASC`,
      )
      .all(
        ...excludedSurfaceKindParams(),
        ...excludedToolNameParams(),
      ) as Record<string, unknown>[];

    // Attach policy rules for each consent record via the associated decision event
    const rules = db
      .prepare(
        `SELECT der.decision_event_id, der.rule_triggered, der.risk_category, der.risk_level, der.reason,
                COALESCE(de.consent_id, cr.id) AS consent_id
         FROM decision_event_rules der
         JOIN decision_events de ON de.id = der.decision_event_id
         JOIN consent_records cr ON cr.decision_event_id = de.id
         WHERE COALESCE(de.consent_id, cr.id) IN (${records.map(() => "?").join(",") || "NULL"})`,
      )
      .all(...records.map((r) => r.id)) as {
      consent_id: string;
      rule_triggered: string;
      risk_category: string;
      risk_level: string;
      reason: string;
    }[];

    const rulesByConsent = new Map<string, typeof rules>();
    for (const rule of rules) {
      const list = rulesByConsent.get(rule.consent_id) ?? [];
      list.push(rule);
      rulesByConsent.set(rule.consent_id, list);
    }

    res.json(
      records.map((record) => {
        const consentRules = rulesByConsent.get(record.id as string) ?? [];
        return {
          ...record,
          tool_gist: summarizeToolGist(record.tool_description as string | null),
          server_name: resolveServerDisplayName(record),
          policy_rules: consentRules.map((r) => ({
            rule: r.rule_triggered,
            riskLevel: r.risk_level,
            reason: r.reason,
            decisionDetails: derivePolicyDecisionDetails(
              r.rule_triggered,
              r.reason,
            ),
          })),
          policy_rules_count: consentRules.length,
          policy_decision_details:
            consentRules.length === 1
              ? derivePolicyDecisionDetails(
                  consentRules[0]?.rule_triggered,
                  consentRules[0]?.reason,
                )
              : null,
        };
      }),
    );
  });

  // Approve a pending consent request; scope controls how long approval lasts
  app.post("/api/consent/:id/approve", (req, res) => {
    refreshDb();
    expireStaleConsentRequests();
    const { id } = req.params;
    const { scope } = req.body as { scope?: string };
    const resolvedScope = scope === "session" ? "session" : "once";

    const info = getDb()
      .prepare(
        `UPDATE consent_records
         SET status = 'approved', scope = ?, resolved_by = 'api', resolved_at = datetime('now')
         WHERE id = ? AND ${getEffectiveConsentStatusCase()} = 'pending'`,
      )
      .run(resolvedScope, id);

    if (info.changes === 0) {
      res
        .status(404)
        .json({ error: "Consent record not found or already resolved" });
      return;
    }
    reconcileConsentReferences({ consentId: id });
    res.json({ id, status: "approved", scope: resolvedScope });
  });

  // Deny a pending consent request; the proxy will hard-block future retries
  app.post("/api/consent/:id/deny", (req, res) => {
    refreshDb();
    expireStaleConsentRequests();
    const { id } = req.params;

    const info = getDb()
      .prepare(
        `UPDATE consent_records
         SET status = 'denied', resolved_by = 'api', resolved_at = datetime('now')
         WHERE id = ? AND ${getEffectiveConsentStatusCase()} = 'pending'`,
      )
      .run(id);

    if (info.changes === 0) {
      res
        .status(404)
        .json({ error: "Consent record not found or already resolved" });
      return;
    }
    reconcileConsentReferences({ consentId: id });
    res.json({ id, status: "denied" });
  });

  // Returns all sessions (session tracking is wired up in a later step)
  app.get("/api/sessions", (_req, res) => {
    const sessions = getDb()
      .prepare(`SELECT * FROM sessions ORDER BY start_time DESC`)
      .all();
    res.json(sessions);
  });

  app.get("/api/events/summary", (req, res) => {
    const query = req.query as Record<string, string>;
    res.json(summarizeEventsByDay(query));
  });

  // Returns all decision events for a given session, each with a nested rules array
  app.get("/api/events/:session_id", (req, res) => {
    const { session_id } = req.params;
    const db = getDb();

    const events = db
      .prepare(
        `SELECT * FROM decision_events WHERE session_id = ? ORDER BY timestamp ASC`,
      )
      .all(session_id) as Record<string, unknown>[];

    if (events.length === 0) {
      res.json([]);
      return;
    }

    // Fetch all rules for these events in one query, then join in JS
    const placeholders = events.map(() => "?").join(",");
    const eventIds = events.map((e) => e.id as string);
    const allRules = db
      .prepare(
        `SELECT * FROM decision_event_rules WHERE decision_event_id IN (${placeholders}) ORDER BY rowid ASC`,
      )
      .all(...eventIds) as Record<string, unknown>[];

    const rulesByEventId = new Map<string, Record<string, unknown>[]>();
    for (const rule of allRules) {
      const eid = rule.decision_event_id as string;
      if (!rulesByEventId.has(eid)) rulesByEventId.set(eid, []);
      rulesByEventId.get(eid)!.push(rule);
    }

    const enriched = events.map((e) => ({
      ...e,
      rules: rulesByEventId.get(e.id as string) ?? [],
    }));

    res.json(enriched);
  });

  // Returns just the rules for a single event — useful for the detail panel
  app.get("/api/event/:event_id/rules", (req, res) => {
    const { event_id } = req.params;
    const rules = getDb()
      .prepare(
        `SELECT * FROM decision_event_rules WHERE decision_event_id = ? ORDER BY rowid ASC`,
      )
      .all(event_id);
    res.json(rules);
  });

  // ─── Session budget ──────────────────────────────────────────────────────────

  // Returns the current session budget status (count, max, percentage).
  // Returns 404 if the session budget hook is not enabled.
  app.get("/api/budget/status", (_req, res) => {
    const controller = getSessionBudgetController();
    if (!controller) {
      res.status(404).json({ error: "Session budget hook is not enabled" });
      return;
    }
    const sessionId = getActiveSessionId();
    res.json(controller.getStatus(sessionId));
  });

  // Extends the session budget for the current session.
  // Body: { "amount": <positive integer, max 500> }
  // Returns the new max on success.
  app.post("/api/budget/extend", (req, res) => {
    const controller = getSessionBudgetController();
    if (!controller) {
      res.status(404).json({ error: "Session budget hook is not enabled" });
      return;
    }

    const { amount } = req.body as { amount?: unknown };

    if (amount === undefined || amount === null) {
      res.status(400).json({ error: "Missing required field: amount" });
      return;
    }

    const parsed = Number(amount);
    if (!Number.isFinite(parsed)) {
      res.status(400).json({ error: "Amount must be a number" });
      return;
    }

    const sessionId = getActiveSessionId();
    const result = controller.extend(sessionId, parsed);

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({ newMax: result.newMax, sessionId });
  });

  // ─── Dashboard read endpoints ────────────────────────────────────────────────

  // Distinct agents seen in sessions
  const agentAliasesPath = path.join(
    os.homedir(),
    ".consentry",
    "agent-aliases.json",
  );
  const agentIconsPath = path.join(
    os.homedir(),
    ".consentry",
    "agent-icons.json",
  );
  const agentGroupsPath = path.join(
    os.homedir(),
    ".consentry",
    "agent-groups.json",
  );
  const agentGroupIconsPath = path.join(
    os.homedir(),
    ".consentry",
    "agent-group-icons.json",
  );

  function readAgentAliases(): Record<string, string> {
    return readJsonFile<Record<string, string>>(agentAliasesPath, {});
  }

  function writeAgentAliases(aliases: Record<string, string>): void {
    fs.mkdirSync(path.dirname(agentAliasesPath), { recursive: true });
    fs.writeFileSync(
      agentAliasesPath,
      JSON.stringify(aliases, null, 2),
      "utf8",
    );
  }

  function readAgentIcons(): Record<string, string> {
    return readJsonFile<Record<string, string>>(agentIconsPath, {});
  }

  function writeAgentIcons(icons: Record<string, string>): void {
    fs.mkdirSync(path.dirname(agentIconsPath), { recursive: true });
    fs.writeFileSync(agentIconsPath, JSON.stringify(icons), "utf8");
  }

  function readAgentGroups(): Record<string, string> {
    return readJsonFile<Record<string, string>>(agentGroupsPath, {});
  }

  function writeAgentGroups(groups: Record<string, string>): void {
    fs.mkdirSync(path.dirname(agentGroupsPath), { recursive: true });
    fs.writeFileSync(agentGroupsPath, JSON.stringify(groups, null, 2), "utf8");
  }

  function readAgentGroupIcons(): Record<string, string> {
    return readJsonFile<Record<string, string>>(agentGroupIconsPath, {});
  }

  function writeAgentGroupIcons(icons: Record<string, string>): void {
    fs.mkdirSync(path.dirname(agentGroupIconsPath), { recursive: true });
    fs.writeFileSync(agentGroupIconsPath, JSON.stringify(icons), "utf8");
  }

  app.get("/api/agents", (_req, res) => {
    refreshDb();
    const db = getDb();
    const agentsByName = new Map<
      string,
      { name: string; last_seen: string | null; integrationKeys: Set<string> }
    >();

    const ensureAgent = (name: string) => {
      const existing = agentsByName.get(name);
      if (existing) return existing;
      const created = {
        name,
        last_seen: null as string | null,
        integrationKeys: new Set<string>(),
      };
      agentsByName.set(name, created);
      return created;
    };

    const shouldIncludeAgent = (value: string | null | undefined): value is string =>
      typeof value === "string" &&
      value.trim() !== "" &&
      value.trim().toLowerCase() !== "unknown";

    const updateLastSeen = (
      target: { last_seen: string | null },
      candidate: string | null | undefined,
    ) => {
      if (!candidate) return;
      if (!target.last_seen || candidate > target.last_seen) {
        target.last_seen = candidate;
      }
    };

    const decisionAgentRows = db
      .prepare(
        `SELECT COALESCE(de.agent_name, s.agent_name) as name,
                de.server_id as integration_key,
                de.timestamp as observed_at
         FROM decision_events de
         LEFT JOIN sessions s ON s.id = de.session_id
         WHERE COALESCE(de.agent_name, s.agent_name) IS NOT NULL
           AND TRIM(COALESCE(de.agent_name, s.agent_name)) != ''
           AND TRIM(COALESCE(de.agent_name, s.agent_name)) != 'Unknown'`,
      )
      .all() as Array<{
      name: string;
      integration_key: string | null;
      observed_at: string | null;
    }>;

    for (const row of decisionAgentRows) {
      if (!shouldIncludeAgent(row.name)) continue;
      const agent = ensureAgent(row.name);
      updateLastSeen(agent, row.observed_at);
      if (row.integration_key) agent.integrationKeys.add(`de:${row.integration_key}`);
    }

    const hookAgentRows = db
      .prepare(
        `SELECT COALESCE(s.agent_name, ho.client_context) as name,
                COALESCE(ho.server_id, ho.server_key, ho.surface_label) as integration_key,
                ho.observed_at
         FROM hook_observations ho
         LEFT JOIN sessions s ON s.id = ho.session_id
         WHERE COALESCE(s.agent_name, ho.client_context) IS NOT NULL
           AND TRIM(COALESCE(s.agent_name, ho.client_context)) != ''
           AND TRIM(COALESCE(s.agent_name, ho.client_context)) != 'Unknown'`,
      )
      .all() as Array<{
      name: string;
      integration_key: string | null;
      observed_at: string | null;
    }>;

    for (const row of hookAgentRows) {
      if (!shouldIncludeAgent(row.name)) continue;
      const agent = ensureAgent(row.name);
      updateLastSeen(agent, row.observed_at);
      if (row.integration_key) agent.integrationKeys.add(`ho:${row.integration_key}`);
    }

    const sessionRows = db
      .prepare(
        `SELECT agent_name, MAX(COALESCE(end_time, start_time)) as last_seen
         FROM sessions
         WHERE agent_name IS NOT NULL
           AND TRIM(agent_name) != ''
           AND TRIM(agent_name) != 'Unknown'
         GROUP BY agent_name`,
      )
      .all() as Array<{ agent_name: string; last_seen: string | null }>;

    for (const row of sessionRows) {
      if (!shouldIncludeAgent(row.agent_name)) continue;
      const agent = ensureAgent(row.agent_name);
      updateLastSeen(agent, row.last_seen);
    }

    const agents = [...agentsByName.values()]
      .map((agent) => ({
        name: agent.name,
        last_seen: agent.last_seen,
        integration_count: agent.integrationKeys.size,
      }))
      .sort((a, b) => {
        if (a.last_seen && b.last_seen) return b.last_seen.localeCompare(a.last_seen);
        if (a.last_seen) return -1;
        if (b.last_seen) return 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      });
    const aliases = readAgentAliases();
    const icons = readAgentIcons();
    const groups = readAgentGroups();
    res.json(
      agents.map((a) => ({
        id: a.name,
        name: a.name,
        last_seen: a.last_seen,
        alias: aliases[a.name] ?? null,
        icon: icons[a.name] ?? null,
        group: groups[a.name] ?? null,
        integration_count: a.integration_count ?? 0,
      })),
    );
  });

  // Distinct integrations (servers + remote connectors) used by a specific agent
  app.get("/api/agents/:name/integrations", (req, res) => {
    const name = decodeURIComponent(req.params.name);
    refreshDb();
    const rows = getDb()
      .prepare(
        `SELECT
           COALESCE(de.surface_label, sv.name, de.server_id) as display_name,
           de.surface_kind,
           MIN(de.timestamp) as first_seen
         FROM decision_events de
         LEFT JOIN sessions s  ON s.id  = de.session_id
         LEFT JOIN servers  sv ON sv.id = de.server_id
         WHERE COALESCE(de.agent_name, s.agent_name) = ?
           AND de.server_id IS NOT NULL
         GROUP BY de.server_id
         ORDER BY display_name COLLATE NOCASE ASC`,
      )
      .all(name) as Array<{
      display_name: string | null;
      surface_kind: string | null;
      first_seen: string | null;
    }>;
    res.json(
      rows.map((r) => {
        const raw = r.display_name ?? "";
        const display_name =
          resolveConnectorAlias(raw) ??
          ((resolveRemoteConnectorDisplayName(raw) ??
            humanizeServerKey(raw) ??
            raw) ||
            "Unknown");
        return {
          display_name,
          surface_kind: r.surface_kind ?? null,
          first_seen: r.first_seen ?? null,
        };
      }),
    );
  });

  app.patch("/api/agents/:name/alias", (req, res) => {
    const name = decodeURIComponent(req.params.name);
    const { alias } = req.body as { alias?: string };
    const aliases = readAgentAliases();
    if (alias && alias.trim()) {
      aliases[name] = alias.trim();
    } else {
      delete aliases[name];
    }
    writeAgentAliases(aliases);
    res.json({ ok: true });
  });

  app.put("/api/agents/:name/icon", (req, res) => {
    const name = decodeURIComponent(req.params.name);
    const { icon } = req.body as { icon?: string };
    if (typeof icon !== "string" || !icon.startsWith("data:image/")) {
      res.status(400).json({ error: "icon must be a base64 image data URL" });
      return;
    }
    // ~68 KB base64 = 50 KB raw image
    if (icon.length > 75000) {
      res.status(400).json({ error: "icon exceeds 50 KB size limit" });
      return;
    }
    const icons = readAgentIcons();
    icons[name] = icon;
    writeAgentIcons(icons);
    res.json({ ok: true });
  });

  app.delete("/api/agents/:name/icon", (req, res) => {
    const name = decodeURIComponent(req.params.name);
    const icons = readAgentIcons();
    delete icons[name];
    writeAgentIcons(icons);
    res.json({ ok: true });
  });

  app.patch("/api/agents/:name/group", (req, res) => {
    const name = decodeURIComponent(req.params.name);
    const { group } = req.body as { group?: string | null };
    const groups = readAgentGroups();
    if (group && group.trim()) {
      groups[name] = group.trim();
    } else {
      delete groups[name];
    }
    writeAgentGroups(groups);
    res.json({ ok: true });
  });

  app.get("/api/groups", (_req, res) => {
    const groups = readAgentGroups();
    const icons = readAgentGroupIcons();
    const names = [...new Set(Object.values(groups))].sort();
    res.json(names.map((name) => ({ name, icon: icons[name] ?? null })));
  });

  app.patch("/api/groups/:name", (req, res) => {
    const oldName = decodeURIComponent(req.params.name);
    const { name: newName } = req.body as { name?: string };
    if (!newName?.trim()) {
      res.status(400).json({ error: "name required" });
      return;
    }
    const trimmed = newName.trim();
    const groups = readAgentGroups();
    for (const agentName of Object.keys(groups)) {
      if (groups[agentName] === oldName) groups[agentName] = trimmed;
    }
    writeAgentGroups(groups);
    // Carry icon over to the new name
    const icons = readAgentGroupIcons();
    if (icons[oldName]) {
      icons[trimmed] = icons[oldName];
      delete icons[oldName];
      writeAgentGroupIcons(icons);
    }
    res.json({ ok: true });
  });

  app.put("/api/groups/:name/icon", (req, res) => {
    const name = decodeURIComponent(req.params.name);
    const { icon } = req.body as { icon?: string };
    if (typeof icon !== "string" || !icon.startsWith("data:image/")) {
      res.status(400).json({ error: "icon must be a base64 image data URL" });
      return;
    }
    if (icon.length > 75000) {
      res.status(400).json({ error: "icon exceeds 50 KB size limit" });
      return;
    }
    const icons = readAgentGroupIcons();
    icons[name] = icon;
    writeAgentGroupIcons(icons);
    res.json({ ok: true });
  });

  app.delete("/api/groups/:name/icon", (req, res) => {
    const name = decodeURIComponent(req.params.name);
    const icons = readAgentGroupIcons();
    delete icons[name];
    writeAgentGroupIcons(icons);
    res.json({ ok: true });
  });

  // Detected AI client surfaces
  app.get("/api/clients/detected", (_req, res) => {
    const localServers = listLocalServers();
    const configSources = new Set(localServers.flatMap((s) => s.configSources));

    res.json({
      claudeDesktop: configSources.has("claude_desktop_config") || detectClientConfigPath("claude_desktop_config") !== null,
      claudeCode: isHookRegistered(),
      openClaw: configSources.has("openclaw_config") || detectClientConfigPath("openclaw_config") !== null,
      picoClaw: configSources.has("picoclaw_config") || detectClientConfigPath("picoclaw_config") !== null,
      zeroClaw: configSources.has("zeroclaw_config") || detectClientConfigPath("zeroclaw_config") !== null,
    });
  });

  // All known MCP servers, merged with live config to compute `protected`
  app.get("/api/servers", (_req, res) => {
    res.json(listLocalServers());
  });

  // Agents that have used each server (by server_id or server name)
  app.get("/api/servers/agents", (_req, res) => {
    refreshDb();
    const rows = getDb()
      .prepare(
        `SELECT de.server_id, sv.name as server_name,
                COALESCE(de.agent_name, s.agent_name) as agent_name
         FROM decision_events de
         LEFT JOIN sessions s ON s.id = de.session_id
         LEFT JOIN servers sv ON sv.id = de.server_id
         WHERE COALESCE(de.agent_name, s.agent_name) IS NOT NULL
           AND TRIM(COALESCE(de.agent_name, s.agent_name)) != ''
           AND TRIM(COALESCE(de.agent_name, s.agent_name)) != 'Unknown'
         GROUP BY de.server_id, COALESCE(de.agent_name, s.agent_name)`,
      )
      .all() as Array<{
      server_id: string | null;
      server_name: string | null;
      agent_name: string;
    }>;
    const aliases = readAgentAliases();
    const groups = readAgentGroups();
    // How an agent is labeled in a "connected agents" list: collapse to its
    // group when one is assigned (so e.g. local-agent-mode-* show as their
    // "Claude Code" group), else its alias, else the raw name. Group membership
    // is user-driven via the Agents tab — this does not affect the Agents tab
    // itself, where each agent stays distinct and drillable.
    const connectedAgentLabel = (agentName: string): string =>
      groups[agentName] ?? aliases[agentName] ?? agentName;
    // Group by server_id, falling back to server_name as key
    const byServer: Record<string, string[]> = {};
    for (const row of rows) {
      const key = row.server_id ?? row.server_name ?? "unknown";
      if (!byServer[key]) byServer[key] = [];
      const displayName = connectedAgentLabel(row.agent_name);
      if (!byServer[key].includes(displayName)) byServer[key].push(displayName);
    }

    // Remote connectors are only in hook_observations (not decision_events).
    // Pull agent names via the session join and bucket them by UUID first.
    const hookRows = getDb()
      .prepare(
        `SELECT DISTINCT ho.server_key, COALESCE(s.agent_name, ho.client_context) as agent_name
         FROM hook_observations ho
         LEFT JOIN sessions s ON s.id = ho.session_id
         WHERE ho.surface_kind = 'remote_connector'
           AND ho.server_key IS NOT NULL
           AND COALESCE(s.agent_name, ho.client_context) IS NOT NULL
           AND TRIM(COALESCE(s.agent_name, ho.client_context)) != ''
           AND TRIM(COALESCE(s.agent_name, ho.client_context)) != 'Unknown'`,
      )
      .all() as Array<{ server_key: string; agent_name: string }>;
    for (const row of hookRows) {
      const key = row.server_key.trim().toLowerCase();
      if (!byServer[key]) byServer[key] = [];
      const displayName = connectedAgentLabel(row.agent_name);
      if (!byServer[key].includes(displayName)) byServer[key].push(displayName);
    }

    // Also index agents under the logical manifest ID (e.g. "gmail_native") so the
    // dashboard can look them up by connector.id rather than UUID.
    const manifestToolIndex = new Map<string, string>(); // tool name → manifest id
    for (const entry of CONNECTOR_MANIFEST) {
      for (const tool of entry.tools)
        manifestToolIndex.set(tool.toLowerCase(), entry.id);
    }
    const uuidToToolRows = getDb()
      .prepare(
        `SELECT DISTINCT server_key, parsed_tool_name
         FROM hook_observations
         WHERE surface_kind = 'remote_connector'
           AND server_key IS NOT NULL AND parsed_tool_name IS NOT NULL`,
      )
      .all() as Array<{ server_key: string; parsed_tool_name: string }>;
    const uuidToManifestId = new Map<string, string>();
    for (const row of uuidToToolRows) {
      const uuid = row.server_key.trim().toLowerCase();
      if (uuidToManifestId.has(uuid)) continue;
      const manifestId = manifestToolIndex.get(
        row.parsed_tool_name.trim().toLowerCase(),
      );
      if (manifestId) uuidToManifestId.set(uuid, manifestId);
    }
    for (const [uuid, manifestId] of uuidToManifestId) {
      const agents = byServer[uuid];
      if (!agents?.length) continue;
      if (!byServer[manifestId]) byServer[manifestId] = [];
      for (const agent of agents) {
        if (!byServer[manifestId].includes(agent))
          byServer[manifestId].push(agent);
      }
    }

    res.json(byServer);
  });

  // Wrap a server with the Consentry proxy
  app.post("/api/servers/:name/wrap", (req, res) => {
    const { name } = req.params;
    let configMap: Record<string, McpServerEntry>;
    try {
      configMap = listClaudeDesktopServers();
    } catch {
      res.status(503).json({ error: "Could not read Claude Desktop config" });
      return;
    }
    const entry = configMap[name];
    if (!entry) {
      res.status(404).json({ error: "Server not found" });
      return;
    }
    if (isWrapped(entry)) {
      res.status(400).json({ error: "Already protected" });
      return;
    }
    const wrapped = wrapEntry(entry);
    addClaudeDesktopServer(name, wrapped);
    res.json({ protected: true, restartRequired: true });
  });

  app.post("/api/servers/sync", (_req, res) => {
    try {
      const result = syncClaudeDesktopServers();
      syncOtherClientServers();
      res.json({
        wrapped: result.wrapped,
        alreadyWrapped: result.alreadyWrapped,
        restartRequired: result.wrapped.length > 0,
      });
    } catch {
      res.status(503).json({ error: "Could not read Claude Desktop config" });
    }
  });

  // Unwrap a server from the Consentry proxy
  app.post("/api/servers/:name/unwrap", (req, res) => {
    const { name } = req.params;
    let configMap: Record<string, McpServerEntry>;
    try {
      configMap = listClaudeDesktopServers();
    } catch {
      res.status(503).json({ error: "Could not read Claude Desktop config" });
      return;
    }
    const entry = configMap[name];
    if (!entry) {
      res.status(404).json({ error: "Server not found" });
      return;
    }
    if (!isWrapped(entry)) {
      res.status(400).json({ error: "Not protected" });
      return;
    }
    const bare: McpServerEntry = {
      command: unwrappedCommand(entry)!,
      args: unwrappedArgs(entry),
      ...(entry.env ? { env: entry.env } : {}),
    };
    addClaudeDesktopServer(name, bare);
    res.json({ protected: false, restartRequired: true });
  });

  // Remote connectors from the hardcoded catalog, enriched with hook status
  app.get("/api/connectors", (_req, res) => {
    res.json(listRemoteConnectors());
  });

  app.get("/api/connectors/debug", (_req, res) => {
    res.json(getRemoteConnectorDebug());
  });

  // Set or clear a user-chosen display name for a remote connector, keyed by
  // its UUID (lowercased). Empty/missing alias clears it.
  app.patch("/api/connectors/:id/alias", (req, res) => {
    const id = decodeURIComponent(req.params.id).trim().toLowerCase();
    if (!id) {
      res.status(400).json({ error: "connector id required" });
      return;
    }
    const { alias } = req.body as { alias?: string | null };
    const aliases = readConnectorAliases();
    if (alias && alias.trim()) {
      aliases[id] = alias.trim();
    } else {
      delete aliases[id];
    }
    writeConnectorAliases(aliases);
    res.json({ ok: true });
  });

  // Installed Claude extensions, enriched with per-extension settings when available
  app.get("/api/extensions", (_req, res) => {
    res.json(listInstalledExtensions());
  });

  app.get("/api/integrations", (_req, res) => {
    const localServers = listLocalServers().map(
      (server): ApiIntegrationSurface => ({
        id: `local:${server.id}`,
        kind: "local_server" as const,
        displayName: server.name,
        description: "",
        callCount: server.call_count,
        evidence: [
          ...server.configSources,
          ...(server.call_count > 0 ? ["activity"] : []),
        ],
        tools: [],
        localServer: server,
      }),
    );

    const remoteConnectors = listRemoteConnectors().map(
      (connector): ApiIntegrationSurface => ({
        id: `remote:${connector.id}`,
        kind: "remote_connector" as const,
        displayName: connector.displayName,
        description: connector.description,
        callCount: 0,
        evidence: ["remote_catalog"],
        tools: connector.tools,
        remoteConnector: connector,
      }),
    );

    const installedExtensions = listInstalledExtensions().map(
      (extension): ApiIntegrationSurface => ({
        id: `extension:${extension.id}`,
        kind: "installed_extension" as const,
        displayName: extension.displayName,
        description: extension.description,
        callCount: extension.observedCallCount,
        evidence: extension.evidence,
        tools: extension.tools,
        installedExtension: extension,
      }),
    );

    res.json([...localServers, ...remoteConnectors, ...installedExtensions]);
  });

  app.get("/api/hook/observations", (_req, res) => {
    refreshDb();
    const rows = getDb()
      .prepare(
        `SELECT id, raw_tool_name, parsed_tool_name, server_key, server_id, origin_kind, client_context, surface_kind, surface_label, session_id, observed_at
         FROM hook_observations
         ORDER BY observed_at DESC
         LIMIT 50`,
      )
      .all();
    res.json(rows);
  });

  // Install the consentry hook into ~/.claude/settings.json
  app.post("/api/hook/install", (_req, res) => {
    if (isHookRegistered()) {
      res.json({ installed: true, alreadyPresent: true });
      return;
    }

    let command = "consentry hook";
    try {
      const resolved = execSync("which consentry", { encoding: "utf8" }).trim();
      const allowed = ["/usr/local/bin/", "/opt/homebrew/bin/", "/usr/bin/"];
      if (
        allowed.some((p) => resolved.startsWith(p)) &&
        /^[a-zA-Z0-9/_.-]+$/.test(resolved)
      ) {
        command = resolved + " hook";
      }
    } catch {
      /* not in PATH — fall back to bare name */
    }

    const settingsPath = path.join(os.homedir(), ".claude", "settings.json");
    let settings: Record<string, unknown> = readJsonFile(
      settingsPath,
      {} as Record<string, unknown>,
    );

    if (!settings.hooks || typeof settings.hooks !== "object")
      settings.hooks = {};
    const hooks = settings.hooks as Record<string, unknown>;
    if (!Array.isArray(hooks.PreToolUse)) hooks.PreToolUse = [];
    (hooks.PreToolUse as unknown[]).push({
      matcher:
        "^(mcp__.+__.+|[A-Za-z][A-Za-z0-9_ -]*:[A-Za-z0-9_.-]+|[A-Za-z][A-Za-z0-9_ -]*)$",
      hooks: [{ type: "command", command, timeout: 10 }],
    });

    const tmp = `${settingsPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, settingsPath);

    res.json({ installed: true, alreadyPresent: false });
  });

  // Active policy — returns the full policy JSON
  app.get("/api/policy", (_req, res) => {
    res.json(safeLoadPolicy());
  });

  // Save a custom policy
  app.put("/api/policy", (req, res) => {
    try {
      refreshDb();
      const policy = req.body as Parameters<typeof savePolicy>[0];
      if (!policy || typeof policy !== "object") {
        res.status(400).json({ error: "Invalid policy body" });
        return;
      }
      savePolicy(policy);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to save policy" });
    }
  });

  // Reset to default policy
  app.delete("/api/policy", (_req, res) => {
    try {
      refreshDb();
      resetPolicy();
    } catch {
      // If reset fails, still return the in-memory default so the dashboard
      // can recover instead of getting stuck behind a 500.
    }
    res.json(safeLoadPolicy());
  });

  // All decision events, optionally filtered, joined with session for agent_name
  app.get("/api/events", (req, res) => {
    const query = req.query as Record<string, string>;
    const result = listEvents(query);
    res.setHeader("X-Total-Count", String(result.total));
    res.json(result.events);
  });

  // ─── Intent analysis connection test ─────────────────────────────────────

  app.post("/api/intent/test", async (req, res) => {
    const { provider, baseUrl, apiKey, model } = req.body as {
      provider: string;
      baseUrl: string;
      apiKey?: string | null;
      model: string;
    };

    if (!baseUrl || !model) {
      res
        .status(400)
        .json({ ok: false, error: "baseUrl and model are required" });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      let testRes: Response;
      const ping = "Respond with the single word: ok";

      if (provider === "anthropic") {
        testRes = await fetch(`${baseUrl.replace(/\/+$/, "")}/v1/messages`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey ?? "",
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model,
            max_tokens: 5,
            messages: [{ role: "user", content: ping }],
          }),
        });
      } else {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
        testRes = await fetch(
          `${baseUrl.replace(/\/+$/, "")}/chat/completions`,
          {
            method: "POST",
            signal: controller.signal,
            headers,
            body: JSON.stringify({
              model,
              max_tokens: 5,
              messages: [{ role: "user", content: ping }],
            }),
          },
        );
      }

      clearTimeout(timer);

      if (!testRes.ok) {
        const body = await testRes.text();
        const snippet = body.slice(0, 300);
        res.json({
          ok: false,
          error: `${testRes.status} ${testRes.statusText}: ${snippet}`,
        });
        return;
      }

      res.json({ ok: true });
    } catch (err: unknown) {
      clearTimeout(timer);
      const msg = err instanceof Error ? err.message : String(err);
      res.json({
        ok: false,
        error: msg.includes("aborted") ? "Request timed out (10s)" : msg,
      });
    }
  });

  // ─── Status ──────────────────────────────────────────────────────────────

  app.get("/api/status", (_req, res) => {
    res.json({
      daemonActive: isDaemonActive(),
      version: "0.1.0",
      apiPort,
      // The dashboard gates the macOS-only Auto-start section on this.
      platform: process.platform,
    });
  });

  // ─── Config read/write ────────────────────────────────────────────────────

  app.get("/api/config", (_req, res) => {
    res.json(loadConsentryConfig());
  });

  app.put("/api/config", (req, res) => {
    const patch = req.body as Partial<ConsentryConfig>;
    const current = loadConsentryConfig();
    const updated: ConsentryConfig = { ...current, ...patch };
    if (patch.hooks !== undefined) {
      updated.hooks = {
        ...(current.hooks ?? {}),
        ...(patch.hooks ?? {}),
      };
      if (patch.hooks?.sessionBudget !== undefined) {
        updated.hooks.sessionBudget = patch.hooks.sessionBudget ?? undefined;
      }
      if (patch.hooks?.rateLimiter !== undefined) {
        updated.hooks.rateLimiter = patch.hooks.rateLimiter ?? undefined;
      }
      if (patch.hooks?.loopDetector !== undefined) {
        updated.hooks.loopDetector = patch.hooks.loopDetector ?? undefined;
      }
      if (patch.hooks?.auditWebhook !== undefined) {
        updated.hooks.auditWebhook = patch.hooks.auditWebhook ?? undefined;
      }
      if (patch.hooks?.dryRun !== undefined) {
        updated.hooks.dryRun = patch.hooks.dryRun ?? undefined;
      }
    }
    // Deep-merge intentAnalysis if present in patch
    if (patch.intentAnalysis !== undefined) {
      updated.intentAnalysis = patch.intentAnalysis ?? undefined;
    }
    if (patch.onboarding !== undefined) {
      updated.onboarding = patch.onboarding ?? undefined;
    }
    saveConsentryConfig(updated);
    loadHooks();
    let autoWrapSyncResult:
      | {
          wrapped: string[];
          alreadyWrapped: string[];
          restartRequired: boolean;
        }
      | undefined;
    if (patch.autoWrap === true && current.autoWrap !== true) {
      const result = syncClaudeDesktopServers();
      autoWrapSyncResult = {
        wrapped: result.wrapped,
        alreadyWrapped: result.alreadyWrapped,
        restartRequired: result.wrapped.length > 0,
      };
    }
    res.json(autoWrapSyncResult ? { ...updated, autoWrapSyncResult } : updated);
  });

  // ─── LaunchAgent (macOS only) ──────────────────────────────────────────────

  const LAUNCH_AGENT_PATH = path.join(
    os.homedir(),
    "Library",
    "LaunchAgents",
    "com.consentry.daemon.plist",
  );

  function escapeXml(s: string): string {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function launchAgentPlist(): string {
    let bin = "consentry";
    try {
      const resolved = execSync("which consentry", { encoding: "utf8" }).trim();
      const allowed = ["/usr/local/bin/", "/opt/homebrew/bin/", "/usr/bin/"];
      if (
        allowed.some((p) => resolved.startsWith(p)) &&
        /^[a-zA-Z0-9/_.-]+$/.test(resolved)
      ) {
        bin = resolved;
      }
    } catch {
      /* fall through */
    }
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.consentry.daemon</string>
  <key>ProgramArguments</key>
  <array>
    <string>${escapeXml(bin)}</string>
    <string>daemon</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <false/>
  <key>StandardOutPath</key>
  <string>${escapeXml(path.join(os.homedir(), ".consentry", "daemon.log"))}</string>
  <key>StandardErrorPath</key>
  <string>${escapeXml(path.join(os.homedir(), ".consentry", "daemon.err"))}</string>
</dict>
</plist>
`;
  }

  app.get("/api/daemon/launch-agent", (_req, res) => {
    res.json({ installed: fs.existsSync(LAUNCH_AGENT_PATH) });
  });

  app.post("/api/daemon/launch-agent", (_req, res) => {
    try {
      const dir = path.dirname(LAUNCH_AGENT_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(LAUNCH_AGENT_PATH, launchAgentPlist(), "utf8");
      res.json({ installed: true });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.delete("/api/daemon/launch-agent", (_req, res) => {
    try {
      if (fs.existsSync(LAUNCH_AGENT_PATH)) fs.unlinkSync(LAUNCH_AGENT_PATH);
      res.json({ installed: false });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      process.stderr.write(
        `[consentry] API ${req.method} ${req.path} failed: ${formatUnknownError(err)}\n`,
      );
      if (res.headersSent) return;
      res.status(500).json({ error: "Internal server error" });
    },
  );

  const server = app.listen(apiPort, () => {
    process.stderr.write(
      `[consentry] API listening on http://localhost:${apiPort}\n`,
    );
  });

  // If another Consentry instance already owns port 9100, skip silently
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      process.stderr.write(
        `[consentry] API already running on port ${apiPort}, skipping\n`,
      );
    } else {
      process.stderr.write(
        `[consentry] API error: ${formatUnknownError(err)}\n`,
      );
    }
  });

  return server;
}
