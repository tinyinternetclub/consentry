import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { spawnSync } from 'child_process';
import { getDb } from '../db/index.js';
import { loadConsentryConfig } from '../hooks/config.js';

// ─── Config file locations ─────────────────────────────────────────────────────

export const CLAUDE_DESKTOP_CONFIG_PATH = process.env.CONSENTRY_CLAUDE_DESKTOP_CONFIG_PATH ?? (process.platform === 'win32'
  ? path.join(os.homedir(), 'AppData', 'Roaming', 'Claude', 'claude_desktop_config.json')
  : path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'));

// OpenClaw probes — first match wins
const OPENCLAW_CONFIG_PROBES = process.env.CONSENTRY_OPENCLAW_CONFIG_PATH
  ? [process.env.CONSENTRY_OPENCLAW_CONFIG_PATH]
  : process.platform === 'win32'
  ? [
      path.join(os.homedir(), 'AppData', 'Roaming', 'OpenClaw', 'openclaw.json'),
      path.join(os.homedir(), '.openclaw', 'openclaw.json'),
      path.join(os.homedir(), '.config', 'openclaw', 'openclaw.json'),
    ]
  : [
      path.join(os.homedir(), 'Library', 'Application Support', 'OpenClaw', 'openclaw.json'),
      path.join(os.homedir(), '.openclaw', 'openclaw.json'),
      path.join(os.homedir(), '.config', 'openclaw', 'openclaw.json'),
    ];

const PICOCLAW_CONFIG_PROBES = process.env.CONSENTRY_PICOCLAW_CONFIG_PATH
  ? [process.env.CONSENTRY_PICOCLAW_CONFIG_PATH]
  : process.platform === 'win32'
  ? [
      path.join(os.homedir(), 'AppData', 'Roaming', 'PicoClaw', 'config.json'),
      path.join(os.homedir(), '.picoclaw', 'config.json'),
      path.join(os.homedir(), '.config', 'picoclaw', 'config.json'),
    ]
  : [
      path.join(os.homedir(), 'Library', 'Application Support', 'PicoClaw', 'config.json'),
      path.join(os.homedir(), '.picoclaw', 'config.json'),
      path.join(os.homedir(), '.config', 'picoclaw', 'config.json'),
    ];

const ZEROCLAW_CONFIG_PROBES = process.env.CONSENTRY_ZEROCLAW_CONFIG_PATH
  ? [process.env.CONSENTRY_ZEROCLAW_CONFIG_PATH]
  : process.platform === 'win32'
  ? [
      path.join(os.homedir(), 'AppData', 'Roaming', 'ZeroClaw', 'config.toml'),
      path.join(os.homedir(), '.zeroclaw', 'config.toml'),
      path.join(os.homedir(), '.config', 'zeroclaw', 'config.toml'),
    ]
  : [
      path.join(os.homedir(), 'Library', 'Application Support', 'ZeroClaw', 'config.toml'),
      path.join(os.homedir(), '.zeroclaw', 'config.toml'),
      path.join(os.homedir(), '.config', 'zeroclaw', 'config.toml'),
    ];

export type ClientSurface =
  | 'claude_desktop'
  | 'openclaw_agent'
  | 'picoclaw'
  | 'zeroclaw';

export type ConfigSource =
  | 'claude_desktop_config'
  | 'openclaw_config'
  | 'picoclaw_config'
  | 'zeroclaw_config';

export type IntegrationType =
  | 'mcp_stdio'
  | 'mcp_sse'
  | 'mcp_streamable_http'
  | 'mcp_http'
  | 'mcp_unknown';

export type PolicyEnforcementPath =
  | 'stdio_proxy'
  | 'client_hook'
  | 'client_managed'
  | 'unknown';

type ClientConfigProfile = {
  configSource: ConfigSource;
  clientSurface: ClientSurface;
  probes: string[];
  supportsWrapping: boolean;
  defaultPolicyEnforcementPath: PolicyEnforcementPath;
};

const CLIENT_CONFIG_PROFILES: ClientConfigProfile[] = [
  {
    configSource: 'claude_desktop_config',
    clientSurface: 'claude_desktop',
    probes: [CLAUDE_DESKTOP_CONFIG_PATH],
    supportsWrapping: true,
    defaultPolicyEnforcementPath: 'stdio_proxy',
  },
  {
    configSource: 'openclaw_config',
    clientSurface: 'openclaw_agent',
    probes: OPENCLAW_CONFIG_PROBES,
    supportsWrapping: true,
    defaultPolicyEnforcementPath: 'stdio_proxy',
  },
  {
    configSource: 'picoclaw_config',
    clientSurface: 'picoclaw',
    probes: PICOCLAW_CONFIG_PROBES,
    supportsWrapping: false,
    defaultPolicyEnforcementPath: 'client_managed',
  },
  {
    configSource: 'zeroclaw_config',
    clientSurface: 'zeroclaw',
    probes: ZEROCLAW_CONFIG_PROBES,
    supportsWrapping: false,
    defaultPolicyEnforcementPath: 'client_managed',
  },
];

export function detectOpenClawConfigPath(): string | null {
  for (const p of OPENCLAW_CONFIG_PROBES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function detectFirstExistingPath(probes: string[]): string | null {
  for (const candidate of probes) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function detectClientConfigPath(configSource: ConfigSource): string | null {
  return detectFirstExistingPath(
    CLIENT_CONFIG_PROFILES.find((profile) => profile.configSource === configSource)?.probes ?? [],
  );
}

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface McpServerEntry {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  type?: string;
  transport?: string;
  headers?: Record<string, string>;
}

export interface ClaudeDesktopConfig {
  mcpServers?: Record<string, McpServerEntry>;
  [key: string]: unknown;
}

// OpenClaw nests mcpServers under each named agent
export interface OpenClawConfig {
  agents?: Record<string, {
    mcpServers?: Record<string, McpServerEntry>;
    [key: string]: unknown;
  }>;
  mcp?: {
    servers?: Record<string, McpServerEntry>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface PicoClawConfig {
  tools?: {
    mcp?: {
      servers?: Record<string, McpServerEntry>;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface ConfiguredMcpServer {
  name: string;
  command: string;
  args: string[];
  entry: McpServerEntry;
  clientSurface: ClientSurface;
  integrationType: IntegrationType;
  configSource: ConfigSource;
  policyEnforcementPath: PolicyEnforcementPath;
  supportsWrapping: boolean;
  configPath: string;
  agentName?: string;
}

export interface ClientConfigInspection {
  configSource: ConfigSource;
  clientSurface: ClientSurface;
  configPath: string | null;
  supportsWrapping: boolean;
  defaultPolicyEnforcementPath: PolicyEnforcementPath;
  servers: ConfiguredMcpServer[];
  parseError?: string;
}

// ─── JSON helpers ──────────────────────────────────────────────────────────────

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function writeJsonFile(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

// ─── Wrap detection ────────────────────────────────────────────────────────────

export function isWrapped(entry: McpServerEntry): boolean {
  const cmd = entry.command ?? '';
  const isConsentry =
    cmd === 'consentry' ||
    cmd.endsWith('/consentry') ||
    cmd.endsWith('\\consentry');
  return isConsentry && Array.isArray(entry.args) && entry.args[0] === 'wrap';
}

// Construct a wrapped version of a bare mcpServers entry.
// agentName is included only for OpenClaw agents, not Claude Desktop.
export function wrapEntry(entry: McpServerEntry, agentName?: string): McpServerEntry {
  if (!entry.command) {
    throw new Error('Only stdio MCP server entries with a command can be wrapped');
  }
  const wrapArgs: string[] = ['wrap'];
  if (agentName) wrapArgs.push('--agent-name', agentName);
  wrapArgs.push('--');
  wrapArgs.push(entry.command);
  if (entry.args?.length) wrapArgs.push(...entry.args);

  const wrapped: McpServerEntry = { command: 'consentry', args: wrapArgs };
  if (entry.env) wrapped.env = entry.env;
  return wrapped;
}

// Extract the underlying command from a wrapped entry
// (the token after '--' in the args array)
export function unwrappedCommand(entry: McpServerEntry): string | null {
  const args = entry.args ?? [];
  const sep = args.indexOf('--');
  return sep !== -1 ? (args[sep + 1] ?? null) : null;
}

export function unwrappedArgs(entry: McpServerEntry): string[] {
  const args = entry.args ?? [];
  const sep = args.indexOf('--');
  return sep !== -1 ? args.slice(sep + 2) : [];
}

// ─── Server ID ─────────────────────────────────────────────────────────────────

import { computeServerId } from '../utils/index.js';
export { computeServerId };

// ─── Claude Desktop: init (wrap all existing) ──────────────────────────────────

export interface WrapResult {
  wrapped: string[];
  alreadyWrapped: string[];
}

function inferIntegrationType(entry: McpServerEntry): IntegrationType {
  const transport = (entry.transport ?? entry.type ?? '').trim().toLowerCase();
  if (transport === 'sse') return 'mcp_sse';
  if (transport === 'streamable-http' || transport === 'streamable_http') return 'mcp_streamable_http';
  if (entry.url) return 'mcp_http';
  if (entry.command) return 'mcp_stdio';
  return 'mcp_unknown';
}

function resolveConfiguredServerCommand(entry: McpServerEntry, integrationType: IntegrationType): string {
  if (entry.command?.trim()) return entry.command.trim();
  if (entry.url?.trim()) {
    const prefix = integrationType === 'mcp_sse' || integrationType === 'mcp_streamable_http'
      ? `${integrationType}:`
      : '';
    return `${prefix}${entry.url.trim()}`;
  }
  return 'unknown-server';
}

function makeConfiguredServer(params: {
  name: string;
  entry: McpServerEntry;
  clientSurface: ClientSurface;
  configSource: ConfigSource;
  policyEnforcementPath: PolicyEnforcementPath;
  supportsWrapping: boolean;
  configPath: string;
  agentName?: string;
}): ConfiguredMcpServer {
  const integrationType = inferIntegrationType(params.entry);
  return {
    name: params.name,
    command: resolveConfiguredServerCommand(params.entry, integrationType),
    args: params.entry.args ?? [],
    entry: params.entry,
    clientSurface: params.clientSurface,
    integrationType,
    configSource: params.configSource,
    policyEnforcementPath: params.policyEnforcementPath,
    supportsWrapping: params.supportsWrapping,
    configPath: params.configPath,
    ...(params.agentName ? { agentName: params.agentName } : {}),
  };
}

function parseJsonConfiguredMcpServers(
  configSource: ConfigSource,
  configPath: string,
  config: unknown,
): ConfiguredMcpServer[] {
  const profile = CLIENT_CONFIG_PROFILES.find((entry) => entry.configSource === configSource);
  if (!profile) return [];

  if (configSource === 'claude_desktop_config') {
    const servers = (config as ClaudeDesktopConfig)?.mcpServers ?? {};
    return Object.entries(servers).map(([name, entry]) =>
      makeConfiguredServer({
        name,
        entry,
        clientSurface: profile.clientSurface,
        configSource,
        policyEnforcementPath: profile.defaultPolicyEnforcementPath,
        supportsWrapping: profile.supportsWrapping,
        configPath,
      }),
    );
  }

  if (configSource === 'openclaw_config') {
    const openClawConfig = config as OpenClawConfig;
    const rootServers = openClawConfig?.mcp?.servers ?? {};
    const agentServers = Object.entries(openClawConfig?.agents ?? {}).flatMap(([agentName, agentCfg]) =>
      Object.entries(agentCfg.mcpServers ?? {}).map(([name, entry]) =>
        makeConfiguredServer({
          name,
          entry,
          clientSurface: profile.clientSurface,
          configSource,
          policyEnforcementPath: profile.defaultPolicyEnforcementPath,
          supportsWrapping: profile.supportsWrapping,
          configPath,
          agentName,
        }),
      ),
    );

    const topLevelServers = Object.entries(rootServers).map(([name, entry]) =>
      makeConfiguredServer({
        name,
        entry,
        clientSurface: profile.clientSurface,
        configSource,
        policyEnforcementPath: profile.defaultPolicyEnforcementPath,
        supportsWrapping: profile.supportsWrapping,
        configPath,
      }),
    );

    return [...agentServers, ...topLevelServers];
  }

  if (configSource === 'picoclaw_config') {
    const servers = (config as PicoClawConfig)?.tools?.mcp?.servers ?? {};
    return Object.entries(servers).map(([name, entry]) =>
      makeConfiguredServer({
        name,
        entry,
        clientSurface: profile.clientSurface,
        configSource,
        policyEnforcementPath: profile.defaultPolicyEnforcementPath,
        supportsWrapping: profile.supportsWrapping,
        configPath,
      }),
    );
  }

  return [];
}

function parseTomlArray(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return [];
  return trimmed
    .slice(1, -1)
    .split(',')
    .map((value) => value.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
}

function parseZeroClawTomlConfiguredMcpServers(configPath: string, rawConfig: string): ConfiguredMcpServer[] {
  const profile = CLIENT_CONFIG_PROFILES.find((entry) => entry.configSource === 'zeroclaw_config');
  if (!profile) return [];

  const servers = new Map<string, McpServerEntry>();
  const lines = rawConfig.split(/\r?\n/);
  let currentName: string | null = null;
  let inModernMcpBlock = false;
  let modernMcpEnabled = false;
  let modernServerRows: Array<Record<string, unknown>> | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line === '[mcp]') {
      currentName = null;
      inModernMcpBlock = true;
      continue;
    }

    const tableMatch = line.match(/^\[mcp_servers\.([^\]]+)\]$/);
    if (tableMatch) {
      currentName = tableMatch[1]?.trim();
      inModernMcpBlock = false;
      if (currentName && !servers.has(currentName)) servers.set(currentName, {});
      continue;
    }

    if (line.startsWith('[') && line.endsWith(']')) {
      currentName = null;
      inModernMcpBlock = false;
      continue;
    }

    if (inModernMcpBlock) {
      const enabledMatch = line.match(/^enabled\s*=\s*(true|false)$/i);
      if (enabledMatch) {
        modernMcpEnabled = enabledMatch[1]?.toLowerCase() === 'true';
        continue;
      }

      const serversMatch = line.match(/^servers\s*=\s*(.+)$/);
      if (serversMatch) {
        const parsed = parseInlineTomlServerArray(serversMatch[1] ?? '');
        if (parsed) modernServerRows = parsed;
        continue;
      }
    }

    if (!currentName) continue;

    const kvMatch = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
    if (!kvMatch) continue;
    const [, key, rawValue] = kvMatch;
    const entry = servers.get(currentName) ?? {};

    if (key === 'command') entry.command = rawValue.trim().replace(/^['"]|['"]$/g, '');
    if (key === 'url') entry.url = rawValue.trim().replace(/^['"]|['"]$/g, '');
    if (key === 'transport' || key === 'type') entry.transport = rawValue.trim().replace(/^['"]|['"]$/g, '');
    if (key === 'args') entry.args = parseTomlArray(rawValue);

    servers.set(currentName, entry);
  }

  if (modernMcpEnabled && modernServerRows?.length) {
    for (const row of modernServerRows) {
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      if (!name) continue;
      const entry: McpServerEntry = {};
      if (typeof row.command === 'string') entry.command = row.command;
      if (typeof row.url === 'string') entry.url = row.url;
      if (typeof row.transport === 'string') entry.transport = row.transport;
      if (Array.isArray(row.args)) entry.args = row.args.filter((value): value is string => typeof value === 'string');
      servers.set(name, entry);
    }
  }

  return [...servers.entries()]
    .filter(([, entry]) => Boolean(entry.command?.trim() || entry.url?.trim()))
    .map(([name, entry]) =>
      makeConfiguredServer({
        name,
        entry,
        clientSurface: profile.clientSurface,
        configSource: profile.configSource,
        policyEnforcementPath: profile.defaultPolicyEnforcementPath,
        supportsWrapping: profile.supportsWrapping,
        configPath,
      }),
    );
}

function parseInlineTomlServerArray(raw: string): Array<Record<string, unknown>> | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null;

  const body = trimmed.slice(1, -1).trim();
  if (!body) return [];

  const normalized = body
    .replace(/\btrue\b/g, 'true')
    .replace(/\bfalse\b/g, 'false')
    .replace(/([A-Za-z0-9_-]+)\s*=/g, '"$1":');

  try {
    return JSON.parse(`[${normalized}]`) as Array<Record<string, unknown>>;
  } catch {
    return null;
  }
}

export function parseConfiguredMcpServers(
  configSource: ConfigSource,
  rawConfig: string,
  configPath: string = '',
): ConfiguredMcpServer[] {
  if (configSource === 'zeroclaw_config') {
    return parseZeroClawTomlConfiguredMcpServers(configPath, rawConfig);
  }

  const parsed = JSON.parse(rawConfig) as unknown;
  return parseJsonConfiguredMcpServers(configSource, configPath, parsed);
}

export function listConfiguredMcpServers(): ConfiguredMcpServer[] {
  const configured: ConfiguredMcpServer[] = [];

  for (const profile of CLIENT_CONFIG_PROFILES) {
    const configPath = detectClientConfigPath(profile.configSource);
    if (!configPath) continue;

    try {
      const rawConfig = fs.readFileSync(configPath, 'utf8');
      configured.push(...parseConfiguredMcpServers(profile.configSource, rawConfig, configPath));
    } catch (err) {
      process.stderr.write(
        `[consentry] failed to read ${profile.configSource} for reconciliation: ${err instanceof Error ? err.message : err}\n`,
      );
    }
  }

  return configured;
}

export function inspectClientConfigurations(): ClientConfigInspection[] {
  return CLIENT_CONFIG_PROFILES.map((profile) => {
    const configPath = detectClientConfigPath(profile.configSource);
    if (!configPath) {
      return {
        configSource: profile.configSource,
        clientSurface: profile.clientSurface,
        configPath: null,
        supportsWrapping: profile.supportsWrapping,
        defaultPolicyEnforcementPath: profile.defaultPolicyEnforcementPath,
        servers: [],
      };
    }

    try {
      const rawConfig = fs.readFileSync(configPath, 'utf8');
      return {
        configSource: profile.configSource,
        clientSurface: profile.clientSurface,
        configPath,
        supportsWrapping: profile.supportsWrapping,
        defaultPolicyEnforcementPath: profile.defaultPolicyEnforcementPath,
        servers: parseConfiguredMcpServers(profile.configSource, rawConfig, configPath),
      };
    } catch (err) {
      return {
        configSource: profile.configSource,
        clientSurface: profile.clientSurface,
        configPath,
        supportsWrapping: profile.supportsWrapping,
        defaultPolicyEnforcementPath: profile.defaultPolicyEnforcementPath,
        servers: [],
        parseError: err instanceof Error ? err.message : String(err),
      };
    }
  });
}

function syncClaudeDesktopServersInternal(
  config: ClaudeDesktopConfig,
  options?: { autoWrap?: boolean; persist?: boolean },
): WrapResult {
  const autoWrap = options?.autoWrap ?? true;
  const persist = options?.persist ?? true;
  const servers = config.mcpServers ?? {};
  const wrapped: string[] = [];
  const alreadyWrapped: string[] = [];
  let changed = false;

  for (const [name, entry] of Object.entries(servers)) {
    const wrappedEntry = isWrapped(entry);
    if (wrappedEntry) {
      alreadyWrapped.push(name);
    }

    const command = wrappedEntry ? unwrappedCommand(entry) : entry.command;
    if (!command) continue;

    const args = wrappedEntry ? unwrappedArgs(entry) : (entry.args ?? []);
    upsertServerRow({
      name,
      command,
      args,
      source: 'auto-detected',
    });

    if (!wrappedEntry && autoWrap) {
      servers[name] = wrapEntry(entry); // no agentName for Claude Desktop
      wrapped.push(name);
      changed = true;
    }
  }

  if (persist && changed) {
    config.mcpServers = servers;
    writeJsonFile(CLAUDE_DESKTOP_CONFIG_PATH, config);
  }

  return { wrapped, alreadyWrapped };
}

export function wrapAllClaudeDesktop(): WrapResult {
  if (!fs.existsSync(CLAUDE_DESKTOP_CONFIG_PATH)) {
    throw new Error(`Claude Desktop config not found at: ${CLAUDE_DESKTOP_CONFIG_PATH}`);
  }

  const config = readJsonFile<ClaudeDesktopConfig>(CLAUDE_DESKTOP_CONFIG_PATH);
  return syncClaudeDesktopServersInternal(config, { autoWrap: true, persist: true });
}

export function syncClaudeDesktopServers(autoWrap: boolean = true): WrapResult {
  if (!fs.existsSync(CLAUDE_DESKTOP_CONFIG_PATH)) {
    return { wrapped: [], alreadyWrapped: [] };
  }

  const config = readJsonFile<ClaudeDesktopConfig>(CLAUDE_DESKTOP_CONFIG_PATH);
  return syncClaudeDesktopServersInternal(config, { autoWrap, persist: true });
}

// ─── OpenClaw: init (wrap all existing) ───────────────────────────────────────

export function wrapAllOpenClaw(configPath: string): WrapResult {
  const config = readJsonFile<OpenClawConfig>(configPath);
  const agents = config.agents ?? {};
  const wrapped: string[] = [];
  const alreadyWrapped: string[] = [];

  for (const [agentName, agentCfg] of Object.entries(agents)) {
    const servers = agentCfg.mcpServers ?? {};
    for (const [serverName, entry] of Object.entries(servers)) {
      const key = `${agentName}/${serverName}`;
      if (isWrapped(entry)) {
        alreadyWrapped.push(key);
      } else {
        if (!entry.command) continue;
        servers[serverName] = wrapEntry(entry, agentName);
        wrapped.push(key);

        upsertServerRow({
          name: serverName,
          command: entry.command,
          args: entry.args ?? [],
          source: 'auto-detected',
        });
      }
    }
    agentCfg.mcpServers = servers;
  }

  if (wrapped.length > 0) {
    config.agents = agents;
    writeJsonFile(configPath, config);
  }

  return { wrapped, alreadyWrapped };
}

// ─── Claude Desktop: add / remove / list ──────────────────────────────────────

export function addClaudeDesktopServer(name: string, entry: McpServerEntry): void {
  let config: ClaudeDesktopConfig = {};
  if (fs.existsSync(CLAUDE_DESKTOP_CONFIG_PATH)) {
    config = readJsonFile<ClaudeDesktopConfig>(CLAUDE_DESKTOP_CONFIG_PATH);
  }
  if (!config.mcpServers) config.mcpServers = {};
  config.mcpServers[name] = entry;
  writeJsonFile(CLAUDE_DESKTOP_CONFIG_PATH, config);
}

// Returns true if the entry was found and removed
export function removeClaudeDesktopServer(name: string): boolean {
  if (!fs.existsSync(CLAUDE_DESKTOP_CONFIG_PATH)) return false;
  const config = readJsonFile<ClaudeDesktopConfig>(CLAUDE_DESKTOP_CONFIG_PATH);
  if (!config.mcpServers?.[name]) return false;
  delete config.mcpServers[name];
  writeJsonFile(CLAUDE_DESKTOP_CONFIG_PATH, config);
  return true;
}

export function listClaudeDesktopServers(): Record<string, McpServerEntry> {
  if (!fs.existsSync(CLAUDE_DESKTOP_CONFIG_PATH)) return {};
  const config = readJsonFile<ClaudeDesktopConfig>(CLAUDE_DESKTOP_CONFIG_PATH);
  return config.mcpServers ?? {};
}

// ─── DB: upsert server row ─────────────────────────────────────────────────────

interface ServerRowParams {
  id?: string;
  name: string;
  command: string;
  args: string[];
  registryIdentifier?: string;
  source: 'registry' | 'manual' | 'auto-detected';
}

export function upsertServerRow(params: ServerRowParams): void {
  const id = params.id ?? computeServerId(params.command, params.args);
  try {
    getDb().prepare(`
      INSERT INTO servers (id, name, command, args, registry_identifier, source)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        command = excluded.command,
        args = excluded.args,
        registry_identifier = COALESCE(excluded.registry_identifier, registry_identifier),
        source = excluded.source
    `).run(
      id,
      params.name,
      params.command,
      JSON.stringify(params.args),
      params.registryIdentifier ?? null,
      params.source,
    );
  } catch (err) {
    process.stderr.write(`[consentry] failed to upsert server row: ${err}\n`);
  }
}

interface ConfiguredServer extends ServerRowParams {}

interface ServerRecordRow {
  id: string;
  name: string | null;
  command: string | null;
  args: string | null;
  tls_enabled?: number | null;
  fingerprint?: string | null;
  tool_list_hash?: string | null;
  last_scanned?: string | null;
  allow_full_context?: number | null;
  registry_identifier?: string | null;
  source?: string | null;
}

export interface ReconcileServerRowsResult {
  configuredServers: number;
  migratedReferences: number;
  backfilledConsents: number;
}

function listConfiguredServers(): ConfiguredServer[] {
  const configured: ConfiguredServer[] = [];
  const seen = new Set<string>();

  for (const server of listConfiguredMcpServers()) {
    const command = isWrapped(server.entry)
      ? unwrappedCommand(server.entry)
      : server.command;
    if (!command) continue;

    const args = isWrapped(server.entry) ? unwrappedArgs(server.entry) : server.args;
    const key = JSON.stringify([
      server.configSource,
      server.clientSurface,
      server.agentName ?? '',
      server.name,
      command,
      args,
    ]);
    if (seen.has(key)) continue;
    seen.add(key);

    configured.push({
      id: computeServerId(command, args),
      name: server.name,
      command,
      args,
      source: 'auto-detected',
    });
  }

  return configured;
}

function migrateServerReferences(newId: string, legacyId: string): number {
  if (legacyId === newId) return 0;

  const db = getDb();
  let changes = 0;

  changes += db.prepare(`UPDATE decision_events SET server_id = ? WHERE server_id = ?`).run(newId, legacyId).changes;
  changes += db.prepare(`UPDATE consent_records SET server_id = ? WHERE server_id = ?`).run(newId, legacyId).changes;
  changes += db.prepare(`
    DELETE FROM tool_annotations
    WHERE server_id = ?
      AND EXISTS (
        SELECT 1
        FROM tool_annotations existing
        WHERE existing.server_id = ?
          AND existing.tool_name = tool_annotations.tool_name
          AND existing.argument_name = tool_annotations.argument_name
      )
  `).run(legacyId, newId).changes;
  changes += db.prepare(`UPDATE tool_annotations SET server_id = ? WHERE server_id = ?`).run(newId, legacyId).changes;
  changes += db.prepare(`UPDATE tool_metadata SET connector_id = ? WHERE connector_id = ?`).run(newId, legacyId).changes;
  changes += db.prepare(`UPDATE intent_bounces SET server_id = ? WHERE server_id = ?`).run(newId, legacyId).changes;
  db.prepare(`DELETE FROM servers WHERE id = ?`).run(legacyId);

  return changes;
}

function backfillConsentServerIds(serverId: string): number {
  return getDb().prepare(`
    UPDATE consent_records
    SET server_id = (
      SELECT de.server_id
      FROM decision_events de
      WHERE de.session_id = consent_records.session_id
        AND de.tool_name = consent_records.tool_name
        AND de.server_id = ?
        AND de.timestamp <= consent_records.created_at
      ORDER BY de.timestamp DESC
      LIMIT 1
    )
    WHERE consent_records.server_id IS NULL
      AND EXISTS (
        SELECT 1
        FROM decision_events de
        WHERE de.session_id = consent_records.session_id
          AND de.tool_name = consent_records.tool_name
          AND de.server_id = ?
          AND de.timestamp <= consent_records.created_at
      )
  `).run(serverId, serverId).changes;
}

export function reconcileConfiguredServerRows(): ReconcileServerRowsResult {
  const configuredServers = listConfiguredServers();
  const db = getDb();
  let migratedReferences = 0;
  let backfilledConsents = 0;

  db.transaction<ConfiguredServer>((servers) => {
    for (const server of servers) {
      const newId = computeServerId(server.command, server.args);
      const commandOnlyId = computeServerId(server.command);
      const legacyIds = new Set<string>();
      if (commandOnlyId !== newId) legacyIds.add(commandOnlyId);

      const sameNameRows = db
        .prepare(`SELECT * FROM servers WHERE name = ?`)
        .all(server.name) as unknown as ServerRecordRow[];

      for (const row of sameNameRows) {
        if (row.id && row.id !== newId) legacyIds.add(row.id);
      }

      const seed = sameNameRows.find((row) => row.id === newId) ?? sameNameRows[0];

      db.prepare(`
        INSERT INTO servers (
          id, name, command, args, tls_enabled, fingerprint, tool_list_hash,
          last_scanned, allow_full_context, registry_identifier, source
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          command = excluded.command,
          args = excluded.args,
          tls_enabled = COALESCE(excluded.tls_enabled, tls_enabled),
          fingerprint = COALESCE(excluded.fingerprint, fingerprint),
          tool_list_hash = COALESCE(excluded.tool_list_hash, tool_list_hash),
          last_scanned = COALESCE(excluded.last_scanned, last_scanned),
          allow_full_context = COALESCE(excluded.allow_full_context, allow_full_context),
          registry_identifier = COALESCE(excluded.registry_identifier, registry_identifier),
          source = excluded.source
      `).run(
        server.id ?? newId,
        server.name,
        server.command,
        JSON.stringify(server.args),
        seed?.tls_enabled ?? null,
        seed?.fingerprint ?? null,
        seed?.tool_list_hash ?? null,
        seed?.last_scanned ?? null,
        seed?.allow_full_context ?? null,
        server.registryIdentifier ?? seed?.registry_identifier ?? null,
        server.source,
      );

      for (const legacyId of legacyIds) {
        migratedReferences += migrateServerReferences(newId, legacyId);
      }

      backfilledConsents += backfillConsentServerIds(newId);
    }
  })(configuredServers);

  return {
    configuredServers: configuredServers.length,
    migratedReferences,
    backfilledConsents,
  };
}

// ─── DB: delete server + all associated records ────────────────────────────────

export function deleteServerRecords(command: string, args: string[] = []): void {
  const serverId = computeServerId(command, args);
  const db = getDb();

  db.prepare(`DELETE FROM servers           WHERE id = ?`).run(serverId);
  db.prepare(`DELETE FROM tool_annotations WHERE server_id = ?`).run(serverId);
  db.prepare(`DELETE FROM decision_events   WHERE server_id = ?`).run(serverId);
}

// ─── Client restart ────────────────────────────────────────────────────────────

export async function promptClientRestart(clientName: string = 'Claude'): Promise<void> {
  if (!/^[a-zA-Z0-9 ._-]+$/.test(clientName)) {
    console.error(`Invalid client name: ${clientName}`);
    return;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise<string>((resolve) => {
    rl.question(`\nRestart ${clientName} now? (y/n) `, resolve);
  });
  rl.close();

  if (answer.trim().toLowerCase() === 'y') {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/IM', `${clientName}.exe`, '/F']);
      await new Promise((r) => setTimeout(r, 800));
      spawnSync('cmd', ['/c', 'start', '', clientName]);
    } else {
      spawnSync('pkill', ['-x', clientName]);
      await new Promise((r) => setTimeout(r, 800));
      spawnSync('open', ['-a', clientName]);
    }
    console.log(`${clientName} restarted.`);
  }
}

// ─── Daemon: watch config for new unwrapped servers ───────────────────────────

// Register servers from non-Claude-Desktop AI clients into the DB so they
// appear in listLocalServers(). Wrapping is not supported for these clients.
export function syncOtherClientServers(): void {
  for (const configSource of ['openclaw_config', 'picoclaw_config', 'zeroclaw_config'] as const) {
    const configPath = detectClientConfigPath(configSource);
    if (!configPath) continue;
    try {
      const rawConfig = fs.readFileSync(configPath, 'utf8');
      const servers = parseConfiguredMcpServers(configSource, rawConfig, configPath);
      for (const server of servers) {
        const command = isWrapped(server.entry) ? (unwrappedCommand(server.entry) ?? server.command) : server.command;
        if (!command) continue;
        const args = isWrapped(server.entry) ? unwrappedArgs(server.entry) : (server.args ?? []);
        upsertServerRow({ name: server.name, command, args, source: 'auto-detected' });
      }
      if (servers.length > 0) {
        process.stderr.write(`[consentry] registered ${servers.length} server(s) from ${configSource}\n`);
      }
    } catch (err) {
      process.stderr.write(`[consentry] could not read ${configSource}: ${err instanceof Error ? err.message : err}\n`);
    }
  }
}

function syncConfig(): void {
  try {
    const autoWrap = loadConsentryConfig().autoWrap ?? true;
    const result = syncClaudeDesktopServers(autoWrap);
    for (const name of result.wrapped) {
      process.stderr.write(`[consentry daemon] new server detected: ${name} — wrapping\n`);
    }

    if (result.wrapped.length > 0) {
      process.stderr.write(`[consentry daemon] config updated — restart Claude Desktop to apply\n`);
    }
  } catch (err) {
    process.stderr.write(`[consentry daemon] sync error: ${err}\n`);
  }

  syncOtherClientServers();
}

let _daemonActive = false;

export function isDaemonActive(): boolean {
  return _daemonActive;
}

export function startDaemon(): void {
  _daemonActive = true;
  process.stderr.write(`[consentry daemon] watching ${CLAUDE_DESKTOP_CONFIG_PATH}\n`);

  syncConfig();

  fs.watch(CLAUDE_DESKTOP_CONFIG_PATH, { persistent: true }, () => {
    syncConfig();
  });
}

// ─── Name derivation for --command escape hatch ────────────────────────────────

// Given a raw command string like "npx -y @modelcontextprotocol/server-github",
// derive a short config key name.
export function deriveServerName(cmdString: string): string {
  const tokens = cmdString.trim().split(/\s+/);
  // Find the last token that looks like a package/path identifier
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    if (t.startsWith('-')) continue; // skip flags

    // npm scoped package: @scope/name → "name"
    if (t.startsWith('@') && t.includes('/')) {
      return t.split('/').pop()!.replace(/^server-/, '');
    }
    // npm unscoped: strip leading @ if any
    const clean = t.replace(/^@/, '');
    return path.basename(clean).replace(/^server-/, '');
  }
  return 'server';
}
