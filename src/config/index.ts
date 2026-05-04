import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { spawnSync } from 'child_process';
import { getDb } from '../db/index.js';

// ─── Config file locations ─────────────────────────────────────────────────────

export const CLAUDE_DESKTOP_CONFIG_PATH = process.platform === 'win32'
  ? path.join(os.homedir(), 'AppData', 'Roaming', 'Claude', 'claude_desktop_config.json')
  : path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');

// OpenClaw probes — first match wins
const OPENCLAW_CONFIG_PROBES = process.platform === 'win32'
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

export function detectOpenClawConfigPath(): string | null {
  for (const p of OPENCLAW_CONFIG_PROBES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface McpServerEntry {
  command: string;
  args?: string[];
  env?: Record<string, string>;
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
  [key: string]: unknown;
}

// ─── JSON helpers ──────────────────────────────────────────────────────────────

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function writeJsonFile(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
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

export function wrapAllClaudeDesktop(): WrapResult {
  if (!fs.existsSync(CLAUDE_DESKTOP_CONFIG_PATH)) {
    throw new Error(`Claude Desktop config not found at: ${CLAUDE_DESKTOP_CONFIG_PATH}`);
  }

  const config = readJsonFile<ClaudeDesktopConfig>(CLAUDE_DESKTOP_CONFIG_PATH);
  const servers = config.mcpServers ?? {};
  const wrapped: string[] = [];
  const alreadyWrapped: string[] = [];

  for (const [name, entry] of Object.entries(servers)) {
    if (isWrapped(entry)) {
      alreadyWrapped.push(name);
    } else {
      const wrappedEntry = wrapEntry(entry); // no agentName for Claude Desktop
      servers[name] = wrappedEntry;
      wrapped.push(name);

      // Record in servers table
      upsertServerRow({
        name,
        command: entry.command,
        args: entry.args ?? [],
        source: 'auto-detected',
      });
    }
  }

  if (wrapped.length > 0) {
    config.mcpServers = servers;
    writeJsonFile(CLAUDE_DESKTOP_CONFIG_PATH, config);
  }

  return { wrapped, alreadyWrapped };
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
  name: string;
  command: string;
  args: string[];
  registryIdentifier?: string;
  source: 'registry' | 'manual' | 'auto-detected';
}

export function upsertServerRow(params: ServerRowParams): void {
  const id = computeServerId(params.command);
  try {
    getDb().prepare(`
      INSERT INTO servers (id, name, command, args, registry_identifier, source)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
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

// ─── DB: delete server + all associated records ────────────────────────────────

export function deleteServerRecords(command: string): void {
  const serverId = computeServerId(command);
  const db = getDb();

  db.prepare(`DELETE FROM servers           WHERE id = ?`).run(serverId);
  db.prepare(`DELETE FROM tool_annotations WHERE server_id = ?`).run(serverId);
  db.prepare(`DELETE FROM decision_events   WHERE server_id = ?`).run(serverId);
}

// ─── Client restart ────────────────────────────────────────────────────────────

export async function promptClientRestart(clientName: string = 'Claude'): Promise<void> {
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

function syncConfig(): void {
  try {
    const servers = listClaudeDesktopServers();
    let wroteAny = false;

    for (const [name, entry] of Object.entries(servers)) {
      if (!isWrapped(entry)) {
        process.stderr.write(`[consentry daemon] new server detected: ${name} — wrapping\n`);
        const wrapped = wrapEntry(entry);
        addClaudeDesktopServer(name, wrapped);
        upsertServerRow({
          name,
          command: entry.command,
          args: entry.args ?? [],
          source: 'auto-detected',
        });
        wroteAny = true;
      }
    }

    if (wroteAny) {
      process.stderr.write(`[consentry daemon] config updated — restart Claude Desktop to apply\n`);
    }
  } catch (err) {
    process.stderr.write(`[consentry daemon] sync error: ${err}\n`);
  }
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
