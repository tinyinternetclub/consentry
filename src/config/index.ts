import fs from "fs";
import os from "os";
import path from "path";
import readline from "readline";
import { spawnSync } from "child_process";
import { getDb } from "../db/index.js";

// ─── Config file locations ─────────────────────────────────────────────────────

export const CLAUDE_DESKTOP_CONFIG_PATH =
  process.platform === "win32"
    ? path.join(
        os.homedir(),
        "AppData",
        "Roaming",
        "Claude",
        "claude_desktop_config.json",
      )
    : path.join(
        os.homedir(),
        "Library",
        "Application Support",
        "Claude",
        "claude_desktop_config.json",
      );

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

// ─── JSON helpers ──────────────────────────────────────────────────────────────

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

function writeJsonFile(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

// ─── Wrap detection ────────────────────────────────────────────────────────────

export function isWrapped(entry: McpServerEntry): boolean {
  const cmd = entry.command ?? "";
  const isConsentry =
    cmd === "consentry" ||
    cmd.endsWith("/consentry") ||
    cmd.endsWith("\\consentry");
  return isConsentry && Array.isArray(entry.args) && entry.args[0] === "wrap";
}

// Construct a wrapped version of a bare mcpServers entry.
// agentName is included only when wrapping an agent-specific config (not Claude Desktop).
export function wrapEntry(
  entry: McpServerEntry,
  agentName?: string,
): McpServerEntry {
  const wrapArgs: string[] = ["wrap"];
  if (agentName) wrapArgs.push("--agent-name", agentName);
  wrapArgs.push("--");
  wrapArgs.push(entry.command);
  if (entry.args?.length) wrapArgs.push(...entry.args);

  const wrapped: McpServerEntry = { command: "consentry", args: wrapArgs };
  if (entry.env) wrapped.env = entry.env;
  return wrapped;
}

// Extract the underlying command from a wrapped entry
// (the token after '--' in the args array)
export function unwrappedCommand(entry: McpServerEntry): string | null {
  const args = entry.args ?? [];
  const sep = args.indexOf("--");
  return sep !== -1 ? (args[sep + 1] ?? null) : null;
}

export function unwrappedArgs(entry: McpServerEntry): string[] {
  const args = entry.args ?? [];
  const sep = args.indexOf("--");
  return sep !== -1 ? args.slice(sep + 2) : [];
}

// ─── Server ID ─────────────────────────────────────────────────────────────────

import { computeServerId } from "../utils/index.js";
export { computeServerId };

// ─── Claude Desktop: init (wrap all existing) ──────────────────────────────────

export interface WrapResult {
  wrapped: string[];
  alreadyWrapped: string[];
}

export function wrapAllClaudeDesktop(): WrapResult {
  if (!fs.existsSync(CLAUDE_DESKTOP_CONFIG_PATH)) {
    throw new Error(
      `Claude Desktop config not found at: ${CLAUDE_DESKTOP_CONFIG_PATH}`,
    );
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
        source: "auto-detected",
      });
    }
  }

  if (wrapped.length > 0) {
    config.mcpServers = servers;
    writeJsonFile(CLAUDE_DESKTOP_CONFIG_PATH, config);
  }

  return { wrapped, alreadyWrapped };
}

// ─── Claude Desktop: add / remove / list ──────────────────────────────────────

export function addClaudeDesktopServer(
  name: string,
  entry: McpServerEntry,
): void {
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

// ─── Server description resolution ────────────────────────────────────────────

// Derive human-readable description from command/args pattern.
// Matches npm packages like @modelcontextprotocol/server-* to known descriptions.
// Custom paths return undefined (generic fallback will be used).
function deriveDescription(command: string, args: string[]): string | undefined {
  // Reconstruct the full command string
  const fullCommand = args.length ? `${command} ${args.join(" ")}` : command;

  // Match @modelcontextprotocol/server-* packages
  const mcpMatch = fullCommand.match(/@modelcontextprotocol\/server-(\w+)/);
  if (mcpMatch) {
    const serverType = mcpMatch[1];
    const descriptions: Record<string, string> = {
      github: "Access GitHub repositories, issues, pull requests, and code search.",
      filesystem: "Read, write, and manage files on the local filesystem.",
      notion: "Search, read, create, and update pages and databases in Notion.",
      postgres: "Query and manage PostgreSQL databases.",
      sqlite: "Query and manage SQLite databases.",
      fetch: "Fetch web content and APIs with configurable request options.",
      puppeteer: "Control headless Chrome for web scraping and automation.",
     Brave: "Control Brave browser for web automation.",
    };
    return descriptions[serverType];
  }

  // Could add more patterns here for other registries
  // For now, custom paths return undefined (no auto-description)
  return undefined;
}

// ─── DB: upsert server row ─────────────────────────────────────────────────────

interface ServerRowParams {
  name: string;
  command: string;
  args: string[];
  registryIdentifier?: string;
  source: "registry" | "manual" | "auto-detected";
  description?: string; // Optional: user-provided description (manual) or auto-derived
}

export function upsertServerRow(params: ServerRowParams): void {
  const id = computeServerId(params.command, params.args);

  // Derive description if not provided (for auto-detected servers from npm packages)
  const derivedDescription = params.description ?? deriveDescription(params.command, params.args);

  try {
    getDb()
      .prepare(
        `
      INSERT INTO servers (id, name, command, args, registry_identifier, source, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        command = excluded.command,
        args = excluded.args,
        registry_identifier = COALESCE(excluded.registry_identifier, registry_identifier),
        source = excluded.source,
        description = COALESCE(excluded.description, description)
    `,
      )
      .run(
        id,
        params.name,
        params.command,
        JSON.stringify(params.args),
        params.registryIdentifier ?? null,
        params.source,
        derivedDescription ?? null,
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
  description?: string | null;
}

export interface ReconcileServerRowsResult {
  configuredServers: number;
  migratedReferences: number;
  backfilledConsents: number;
}

function listConfiguredServers(): ConfiguredServer[] {
  const configured: ConfiguredServer[] = [];
  const seen = new Set<string>();

  const pushServer = (name: string, entry: McpServerEntry): void => {
    const command = isWrapped(entry) ? unwrappedCommand(entry) : entry.command;
    if (!command) return;

    const args = isWrapped(entry) ? unwrappedArgs(entry) : (entry.args ?? []);
    const key = JSON.stringify([name, command, args]);
    if (seen.has(key)) return;
    seen.add(key);

    configured.push({
      name,
      command,
      args,
      source: "auto-detected",
    });
  };

  try {
    for (const [name, entry] of Object.entries(listClaudeDesktopServers())) {
      pushServer(name, entry);
    }
  } catch {
    // Ignore missing/unreadable config and continue with any other sources.
  }

  return configured;
}

function migrateServerReferences(newId: string, legacyId: string): number {
  if (legacyId === newId) return 0;

  const db = getDb();
  let changes = 0;

  changes += db
    .prepare(`UPDATE decision_events SET server_id = ? WHERE server_id = ?`)
    .run(newId, legacyId).changes;
  changes += db
    .prepare(`UPDATE consent_records SET server_id = ? WHERE server_id = ?`)
    .run(newId, legacyId).changes;
  changes += db
    .prepare(`UPDATE tool_annotations SET server_id = ? WHERE server_id = ?`)
    .run(newId, legacyId).changes;
  changes += db
    .prepare(`UPDATE tool_metadata SET connector_id = ? WHERE connector_id = ?`)
    .run(newId, legacyId).changes;
  changes += db
    .prepare(`UPDATE intent_bounces SET server_id = ? WHERE server_id = ?`)
    .run(newId, legacyId).changes;
  db.prepare(`DELETE FROM servers WHERE id = ?`).run(legacyId);

  return changes;
}

function backfillConsentServerIds(serverId: string): number {
  return getDb()
    .prepare(
      `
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
  `,
    )
    .run(serverId, serverId).changes;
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

      const seed =
        sameNameRows.find((row) => row.id === newId) ?? sameNameRows[0];

      // Derive description if not already set (COALESCE pattern: prefer existing)
      const derivedDesc = deriveDescription(server.command, server.args) ?? null;

      db.prepare(
        `
        INSERT INTO servers (
          id, name, command, args, tls_enabled, fingerprint, tool_list_hash,
          last_scanned, allow_full_context, registry_identifier, source, description
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
          source = excluded.source,
          description = COALESCE(excluded.description, description)
      `,
      ).run(
        newId,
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
        server.description ?? seed?.description ?? derivedDesc,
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

export function deleteServerRecords(
  command: string,
  args: string[] = [],
): void {
  const serverId = computeServerId(command, args);
  const db = getDb();

  db.prepare(`DELETE FROM servers           WHERE id = ?`).run(serverId);
  db.prepare(`DELETE FROM tool_annotations WHERE server_id = ?`).run(serverId);
  db.prepare(`DELETE FROM decision_events   WHERE server_id = ?`).run(serverId);
}

// ─── Client restart ────────────────────────────────────────────────────────────

export async function promptClientRestart(
  clientName: string = "Claude",
): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await new Promise<string>((resolve) => {
    rl.question(`\nRestart ${clientName} now? (y/n) `, resolve);
  });
  rl.close();

  if (answer.trim().toLowerCase() === "y") {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/IM", `${clientName}.exe`, "/F"]);
      await new Promise((r) => setTimeout(r, 800));
      spawnSync("cmd", ["/c", "start", "", clientName]);
    } else {
      spawnSync("pkill", ["-x", clientName]);
      await new Promise((r) => setTimeout(r, 800));
      spawnSync("open", ["-a", clientName]);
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
        process.stderr.write(
          `[consentry daemon] new server detected: ${name} — wrapping\n`,
        );
        const wrapped = wrapEntry(entry);
        addClaudeDesktopServer(name, wrapped);
        upsertServerRow({
          name,
          command: entry.command,
          args: entry.args ?? [],
          source: "auto-detected",
        });
        wroteAny = true;
      }
    }

    if (wroteAny) {
      process.stderr.write(
        `[consentry daemon] config updated — restart Claude Desktop to apply\n`,
      );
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
  process.stderr.write(
    `[consentry daemon] watching ${CLAUDE_DESKTOP_CONFIG_PATH}\n`,
  );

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
    if (t.startsWith("-")) continue; // skip flags

    // npm scoped package: @scope/name → "name"
    if (t.startsWith("@") && t.includes("/")) {
      return t
        .split("/")
        .pop()!
        .replace(/^server-/, "");
    }
    // npm unscoped: strip leading @ if any
    const clean = t.replace(/^@/, "");
    return path.basename(clean).replace(/^server-/, "");
  }
  return "server";
}
