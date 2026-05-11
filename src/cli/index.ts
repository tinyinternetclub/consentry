#!/usr/bin/env node
import { startProxy } from '../proxy/index.js';
import { startApi } from '../api/index.js';
import {
  CLAUDE_DESKTOP_CONFIG_PATH,
  detectOpenClawConfigPath,
  wrapAllClaudeDesktop,
  wrapAllOpenClaw,
  addClaudeDesktopServer,
  removeClaudeDesktopServer,
  listClaudeDesktopServers,
  isWrapped,
  unwrappedCommand,
  unwrappedArgs,
  wrapEntry,
  upsertServerRow,
  deleteServerRecords,
  deriveServerName,
  promptClientRestart,
  startDaemon,
  reconcileConfiguredServerRows,
} from '../config/index.js';
import { search, syncRegistryCache, cacheInfo, getRunCommand } from '../registry/index.js';
import readline from 'readline';
import { initDatabase } from '../db/index.js';
import type { ReconcileServerRowsResult } from '../config/index.js';

const API_BASE = 'http://localhost:9100';
const argv = process.argv.slice(2); // drop 'node' and script path
const subcommand = argv[0];

// Wraps fetch with a friendly error for when the proxy isn't running.
// Returns null if the API is unreachable (caller can fall back to direct DB).
async function apiFetch(url: string, init?: RequestInit): Promise<Response | null> {
  try {
    return await fetch(url, init);
  } catch {
    return null;
  }
}

// Simple interactive prompt helper
function ask(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (ans) => { rl.close(); resolve(ans); });
  });
}

function reconcileServerRowsOnStartup(): ReconcileServerRowsResult {
  const result = reconcileConfiguredServerRows();
  if (result.migratedReferences === 0 && result.backfilledConsents === 0) return result;

  process.stderr.write(
    `[consentry] reconciled ${result.configuredServers} configured server(s): ` +
      `${result.migratedReferences} migrated reference(s), ` +
      `${result.backfilledConsents} consent backfill(s)\n`,
  );
  return result;
}

// ─── consentry wrap ───────────────────────────────────────────────────────────

if (subcommand === 'wrap') {
  // Everything after '--' is the real server command + args
  // e.g. consentry wrap --agent-name main -- npx @modelcontextprotocol/server-github
  const separatorIndex = argv.indexOf('--');

  if (separatorIndex === -1 || separatorIndex === argv.length - 1) {
    console.error('Usage: consentry wrap [--agent-name <name>] -- <command> [args...]');
    process.exit(1);
  }

  // Parse optional --agent-name from the flags between 'wrap' and '--'
  const flags = argv.slice(1, separatorIndex);
  const agentNameIndex = flags.indexOf('--agent-name');
  const agentName = agentNameIndex !== -1 ? flags[agentNameIndex + 1] : undefined;

  const [command, ...args] = argv.slice(separatorIndex + 1);
  await initDatabase();
  reconcileServerRowsOnStartup();
  startApi();
  await startProxy(command, args, agentName);

// ─── consentry init ───────────────────────────────────────────────────────────

} else if (subcommand === 'init') {
  await initDatabase();
  let didWrapAnything = false;

  // Claude Desktop
  try {
    const result = wrapAllClaudeDesktop();
    if (result.wrapped.length > 0) {
      console.log(`\nClaude Desktop — wrapped ${result.wrapped.length} server(s):`);
      for (const name of result.wrapped) console.log(`  ✓ ${name}`);
      didWrapAnything = true;
    } else if (result.alreadyWrapped.length > 0) {
      console.log(`\nClaude Desktop — all ${result.alreadyWrapped.length} server(s) already wrapped.`);
    } else {
      console.log('\nClaude Desktop — no servers configured.');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`\nClaude Desktop — skipped: ${msg}`);
  }

  // OpenClaw
  const openClawPath = detectOpenClawConfigPath();
  if (openClawPath) {
    try {
      const result = wrapAllOpenClaw(openClawPath);
      if (result.wrapped.length > 0) {
        console.log(`\nOpenClaw (${openClawPath}) — wrapped ${result.wrapped.length} server(s):`);
        for (const name of result.wrapped) console.log(`  ✓ ${name}`);
        didWrapAnything = true;
      } else if (result.alreadyWrapped.length > 0) {
        console.log(`\nOpenClaw — all ${result.alreadyWrapped.length} server(s) already wrapped.`);
      } else {
        console.log('\nOpenClaw — no servers configured.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`\nOpenClaw — error: ${msg}`);
    }
  }

  if (didWrapAnything) {
    await promptClientRestart();
  } else {
    console.log('\nNothing to do.');
  }

  console.log('\nTip: Run "consentry daemon" to auto-wrap any new MCP servers added in the future.');
  console.log('     For persistent protection, add it to your shell profile or a LaunchAgent.');

// ─── consentry list ───────────────────────────────────────────────────────────

} else if (subcommand === 'list') {
  const servers = listClaudeDesktopServers();
  const names = Object.keys(servers);

  if (names.length === 0) {
    console.log('No servers configured.');
  } else {
    console.log(`\nConfigured servers (${names.length}):\n`);
    for (const name of names) {
      const entry = servers[name];
      const wrapped = isWrapped(entry);
      const underlying = wrapped ? unwrappedCommand(entry) : null;
      const underlyingArgs = wrapped ? unwrappedArgs(entry) : (entry.args ?? []);

      const displayCmd = underlying
        ? `${underlying} ${underlyingArgs.join(' ')}`.trim()
        : `${entry.command} ${(entry.args ?? []).join(' ')}`.trim();

      const status = wrapped ? '✓ wrapped' : '⚠ not wrapped';
      console.log(`  ${name}`);
      console.log(`    Command: ${displayCmd}`);
      console.log(`    Status:  ${status}`);
    }
    console.log('');
  }

// ─── consentry search <query> ─────────────────────────────────────────────────

} else if (subcommand === 'search') {
  const query = argv.slice(1).join(' ');
  if (!query) {
    console.error('Usage: consentry search <query>');
    process.exit(1);
  }

  process.stdout.write(`Searching registry for "${query}"...`);
  const { servers, fromCache } = await search(query);
  process.stdout.write(fromCache ? ' (from cache)\n\n' : ' (live)\n\n');

  if (servers.length === 0) {
    console.log('No results found.');
    const info = cacheInfo();
    if (!info) {
      console.log('Tip: run "consentry registry sync" to build a local cache.');
    }
  } else {
    for (const [i, s] of servers.entries()) {
      const run = getRunCommand(s);
      console.log(`  [${i + 1}] ${s.title ?? s.name}`);
      if (s.description) console.log(`      ${s.description}`);
      if (run) console.log(`      Run: ${run.command} ${run.args.join(' ')}`);
      console.log('');
    }
  }

// ─── consentry add ────────────────────────────────────────────────────────────

} else if (subcommand === 'add') {
  await initDatabase();
  const commandFlagIndex = argv.indexOf('--command');

  if (commandFlagIndex !== -1) {
    // ── consentry add --command "<cmd>" ──────────────────────────────────────
    const rawCmd = argv[commandFlagIndex + 1];
    if (!rawCmd) {
      console.error('Usage: consentry add --command "<command and args>"');
      process.exit(1);
    }

    const tokens = rawCmd.trim().split(/\s+/);
    const [cmd, ...cmdArgs] = tokens;
    const suggestedName = deriveServerName(rawCmd);

    const name = (await ask(`Server name [${suggestedName}]: `)).trim() || suggestedName;

    const wrappedEntry = wrapEntry({ command: cmd, args: cmdArgs });
    addClaudeDesktopServer(name, wrappedEntry);
    upsertServerRow({ name, command: cmd, args: cmdArgs, source: 'manual' });

    console.log(`\nAdded "${name}" to Claude Desktop config.`);
    await promptClientRestart();

  } else {
    // ── consentry add <name> ─────────────────────────────────────────────────
    const query = argv.slice(1).join(' ');
    if (!query) {
      console.error('Usage: consentry add <name>');
      console.error('       consentry add --command "<command and args>"');
      process.exit(1);
    }

    process.stdout.write(`Searching registry for "${query}"...`);
    const { servers, fromCache } = await search(query);
    process.stdout.write(fromCache ? ' (from cache)\n\n' : ' (live)\n\n');

    if (servers.length === 0) {
      console.error(`No registry results for "${query}".`);
      console.error('Try a different search term, or use: consentry add --command "<cmd>"');
      process.exit(1);
    }

    // Display matches
    for (const [i, s] of servers.entries()) {
      const run = getRunCommand(s);
      console.log(`  [${i + 1}] ${s.title ?? s.name}`);
      if (s.description) console.log(`      ${s.description}`);
      if (run) console.log(`      Run: ${run.command} ${run.args.join(' ')}`);
      console.log('');
    }

    // Single match — confirm automatically
    let selected = servers[0];
    if (servers.length > 1) {
      const input = await ask(`Select [1-${servers.length}] or 0 to cancel: `);
      const idx = parseInt(input, 10);
      if (idx === 0) { console.log('Cancelled.'); process.exit(0); }
      if (isNaN(idx) || idx < 1 || idx > servers.length) {
        console.error('Invalid selection.');
        process.exit(1);
      }
      selected = servers[idx - 1];
    } else {
      const confirm = await ask(`Add "${selected.title ?? selected.name}"? (y/n) `);
      if (confirm.trim().toLowerCase() !== 'y') {
        console.log('Cancelled.');
        process.exit(0);
      }
    }

    const run = getRunCommand(selected);
    if (!run) {
      console.error('Could not determine run command for this server. Use --command instead.');
      process.exit(1);
    }

    const name = selected.name;
    const wrappedEntry = wrapEntry({ command: run.command, args: run.args });
    addClaudeDesktopServer(name, wrappedEntry);
    upsertServerRow({
      name,
      command: run.command,
      args: run.args,
      registryIdentifier: run.identifier,
      source: 'registry',
    });

    console.log(`\nAdded "${name}" to Claude Desktop config.`);
    await promptClientRestart();
  }

// ─── consentry remove <name> ──────────────────────────────────────────────────

} else if (subcommand === 'remove') {
  await initDatabase();
  const name = argv[1];
  if (!name) {
    console.error('Usage: consentry remove <name>');
    process.exit(1);
  }

  const servers = listClaudeDesktopServers();
  const entry = servers[name];
  if (!entry) {
    console.error(`Server "${name}" not found in Claude Desktop config.`);
    process.exit(1);
  }

  const confirm = await ask(`Remove "${name}"? This will delete all associated DB records. (y/n) `);
  if (confirm.trim().toLowerCase() !== 'y') {
    console.log('Cancelled.');
    process.exit(0);
  }

  // Get the underlying command before removing (for DB cleanup)
  const underlyingCmd = isWrapped(entry) ? unwrappedCommand(entry) : entry.command;
  const underlyingArgs = isWrapped(entry) ? unwrappedArgs(entry) : (entry.args ?? []);

  const removed = removeClaudeDesktopServer(name);
  if (!removed) {
    console.error(`Failed to remove "${name}".`);
    process.exit(1);
  }

  if (underlyingCmd) deleteServerRecords(underlyingCmd, underlyingArgs);

  console.log(`\nRemoved "${name}" and cleaned up associated DB records.`);
  await promptClientRestart();

// ─── consentry registry sync ──────────────────────────────────────────────────

} else if (subcommand === 'registry' && argv[1] === 'sync') {
  process.stdout.write('Syncing MCP Registry...');
  const count = await syncRegistryCache();
  console.log(` done. ${count} servers cached.`);

// ─── consentry pending ────────────────────────────────────────────────────────

} else if (subcommand === 'pending') {
  const res = await apiFetch(`${API_BASE}/api/consent/pending`);
  if (!res) {
    // API not running — fall back to direct DB query
    await initDatabase();
    const { getDb } = await import('../db/index.js');
    const db = getDb();
    const dbRecords = db.prepare(
      `SELECT * FROM consent_records WHERE status = 'pending' ORDER BY created_at DESC`
    ).all() as Array<Record<string, unknown>>;

    if (dbRecords.length === 0) {
      console.log('No pending consent requests.');
      process.exit(0);
    }

    // Display minimal info from DB records
    console.log(`\nPending approval requests (${dbRecords.length}):\n`);
    for (const [i, r] of dbRecords.entries()) {
      const what = (r.human_summary as string) ?? (r.tool_name as string);
      console.log(`  [${i + 1}] ${what}`);
      if (r.tool_name) console.log(`      Tool: ${r.tool_name}`);
      console.log(`      Risk: ${r.risk_level} (${r.risk_category})`);
      console.log(`      ID:   ${r.id}`);
      console.log(`      consentry approve ${r.id}`);
      console.log('');
    }
    process.exit(0);
  }
  if (!res.ok) {
    console.error(`Error: ${res.status} ${res.statusText} — is consentry running?`);
    process.exit(1);
  }

  const records = await res.json() as Array<{
    id: string;
    tool_name: string;
    execution_summary: string;
    human_summary: string | null;
    risk_category: string;
    risk_level: string;
    risk_subtype: string | null;
    subtype_confidence: string | null;
    created_at: string;
    declared_intent: string | null;
    intent_match: string | null;
    intent_match_reason: string | null;
    agent_name: string | null;
  }>;

  if (records.length === 0) {
    console.log('No pending consent requests.');
  } else {
    console.log(`\nPending approval requests (${records.length}):\n`);

    // Human-readable intent match descriptions
    const MATCH_DESCRIPTIONS: Record<string, string> = {
      plausible:
        "The agent's stated reason aligns with the actual action it wants to perform.",
      suspicious:
        "The agent's stated reason does not fully match the actual action it wants to perform.",
      contradictory:
        "The agent's stated reason contradicts the actual action it wants to perform.",
      error:
        'Consentry was unable to verify the intent for this action.',
    };

    // Build the "What this means" explanation using risk_category + risk_subtype + subtype_confidence.
    // Confidence drives language: high = "will", medium = "may", low/unknown = generic.
    function buildExplanation(category: string, subtype: string | null, confidence: string | null): string {
      // Filesystem
      if (category === 'filesystem_path') {
        if (subtype === 'read' && confidence === 'high') {
          return 'This action will read a file on your computer. It will not\n' +
                 '    modify or delete any files.';
        }
        if (subtype === 'read' && confidence === 'medium') {
          return 'This action may read files on your computer. It is not\n' +
                 '    expected to modify or delete any files.';
        }
        if (subtype === 'write' && confidence === 'high') {
          return 'This action will write to a file on your computer. This may\n' +
                 '    create a new file or modify an existing one.';
        }
        if (subtype === 'write' && confidence === 'medium') {
          return 'This action may modify files on your computer. This could\n' +
                 '    create new files or change existing ones.';
        }
        if (subtype === 'delete' && confidence === 'high') {
          return 'This action will delete a file from your computer. This\n' +
                 '    cannot be undone.';
        }
        if (subtype === 'delete' && confidence === 'medium') {
          return 'This action may delete files from your computer. Deleted\n' +
                 '    files may not be recoverable.';
        }
        // Unknown subtype or low confidence — generic
        return 'This action will access files on your computer. It may expose\n' +
               '    file names and folder structure within that path.';
      }

      // Shell
      if (category === 'shell_command') {
        if (subtype === 'execute' && (confidence === 'high' || confidence === 'medium')) {
          return 'This action will run a command on your computer. Shell commands\n' +
                 '    can read, modify, or delete files.';
        }
        return 'This action will run a command on your computer. Shell commands\n' +
               '    can read, modify, or delete files.';
      }

      // Network
      if (category === 'network_target') {
        if (subtype === 'network_send' && confidence === 'high') {
          return 'This action will send data to an external server or website.';
        }
        if (subtype === 'network_send' && confidence === 'medium') {
          return 'This action may send data to an external server or website.';
        }
        if (subtype === 'read' && (confidence === 'high' || confidence === 'medium')) {
          return 'This action will fetch data from an external server or website.\n' +
                 '    It is not expected to send your data externally.';
        }
        return 'This action will connect to an external server or website.\n' +
               '    It may send or receive data over the network.';
      }

      // Persistence
      if (category === 'persistence_schedule') {
        return 'This action will create a scheduled task that runs automatically,\n' +
               '    even when you are not actively using the application.';
      }

      if (!category || category === 'unknown') {
        return 'The risk profile of this action could not be determined.';
      }
      return `This action involves ${category.replace(/_/g, ' ')}.`;
    }

    for (const [i, r] of records.entries()) {
      const what = r.human_summary ?? r.tool_name;
      const riskLevel = r.risk_level.charAt(0).toUpperCase() + r.risk_level.slice(1);
      const explanation = buildExplanation(r.risk_category, r.risk_subtype, r.subtype_confidence);

      console.log(`  ── Approval Request #${i + 1} ${'─'.repeat(40)}`);
      console.log('');
      console.log(`  ${what}`);
      console.log('');
      console.log(`  What this means:`);
      console.log(`    ${explanation}`);
      console.log('');
      if (r.declared_intent) {
        console.log(`  The agent's stated reason:`);
        console.log(`    "${r.declared_intent}"`);
        console.log('');
      }
      console.log(`  Risk level: ${riskLevel}`);
      console.log('');
      if (r.intent_match && r.intent_match !== 'unknown') {
        console.log(`  Intent check:`);
        const matchDesc = MATCH_DESCRIPTIONS[r.intent_match] ?? r.intent_match;
        console.log(`    ${matchDesc}`);
        console.log('');
      }
      const agentLabel = r.agent_name ?? 'unknown';
      console.log(`  Agent:     ${agentLabel}`);
      console.log(`  Received:  ${r.created_at}`);
      console.log(`  ID:        ${r.id}`);
      console.log('');
      console.log('  ┌─────────────────────────────────────────────────────');
      console.log(`  │ Allow once:        consentry approve ${r.id}`);
      console.log(`  │ Allow for session: consentry approve ${r.id} --scope session`);
      console.log(`  │ Deny:              consentry deny ${r.id}`);
      console.log('  └─────────────────────────────────────────────────────');
      console.log('');
    }
  }

// ─── consentry approve <id> [--scope once|session] ───────────────────────────

} else if (subcommand === 'approve') {
  const id = argv[1];
  if (!id) {
    console.error('Usage: consentry approve <id> [--scope once|session]');
    process.exit(1);
  }

  const scopeFlag = argv.indexOf('--scope');
  const scope = scopeFlag !== -1 ? argv[scopeFlag + 1] : 'once';

  if (scope !== 'once' && scope !== 'session') {
    console.error('--scope must be "once" or "session"');
    process.exit(1);
  }

  // Try the REST API first; fall back to direct DB if the proxy isn't running
  const res = await apiFetch(`${API_BASE}/api/consent/${id}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope }),
  });

  if (res) {
    if (!res.ok) {
      const body = await res.text();
      console.error(`Error ${res.status}: ${body}`);
      process.exit(1);
    }
    const result = await res.json() as { id: string; status: string; scope: string };
    console.log(`✅ Approved (${result.scope}): ${result.id}`);
  } else {
    // Direct DB fallback (no proxy running — e.g. hook-only mode)
    await initDatabase();
    const { getDb } = await import('../db/index.js');
    const db = getDb();
    const record = db.prepare(
      `SELECT id, status FROM consent_records WHERE id = ?`
    ).get(id) as { id: string; status: string } | undefined;

    if (!record) {
      console.error(`No consent record found with ID: ${id}`);
      process.exit(1);
    }
    if (record.status !== 'pending') {
      console.error(`Record ${id} is already ${record.status}.`);
      process.exit(1);
    }

    db.prepare(
      `UPDATE consent_records SET status = 'approved', scope = ?, resolved_by = 'cli', resolved_at = datetime('now') WHERE id = ?`
    ).run(scope, id);
    db.save();
    console.log(`✅ Approved (${scope}): ${id}`);
  }

// ─── consentry deny <id> ─────────────────────────────────────────────────────

} else if (subcommand === 'deny') {
  const id = argv[1];
  if (!id) {
    console.error('Usage: consentry deny <id>');
    process.exit(1);
  }

  const res = await apiFetch(`${API_BASE}/api/consent/${id}/deny`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  if (res) {
    if (!res.ok) {
      const body = await res.text();
      console.error(`Error ${res.status}: ${body}`);
      process.exit(1);
    }
    const result = await res.json() as { id: string; status: string };
    console.log(`🚫 Denied: ${result.id}`);
  } else {
    // Direct DB fallback
    await initDatabase();
    const { getDb } = await import('../db/index.js');
    const db = getDb();
    const record = db.prepare(
      `SELECT id, status FROM consent_records WHERE id = ?`
    ).get(id) as { id: string; status: string } | undefined;

    if (!record) {
      console.error(`No consent record found with ID: ${id}`);
      process.exit(1);
    }
    if (record.status !== 'pending') {
      console.error(`Record ${id} is already ${record.status}.`);
      process.exit(1);
    }

    db.prepare(
      `UPDATE consent_records SET status = 'denied', resolved_by = 'cli', resolved_at = datetime('now') WHERE id = ?`
    ).run(id);
    db.save();
    console.log(`🚫 Denied: ${id}`);
  }

// ─── consentry policy ────────────────────────────────────────────────────────

} else if (subcommand === 'policy') {
  await initDatabase();
  const { loadPolicy, savePolicy, resetPolicy } = await import('../policy/index.js');

  const policyAction = argv[1]; // set | add | remove | reset | undefined

  if (!policyAction) {
    // consentry policy  — show active policy
    const policy = loadPolicy();
    const isDefault = policy.policy_id === 'default';
    console.log('');
    console.log(`Active policy: ${isDefault ? 'Default (no custom policy configured)' : policy.policy_id}`);
    console.log('');
    console.log(JSON.stringify(policy, null, 2));
    console.log('');
    if (isDefault) {
      console.log('To configure a custom policy, open the Consentry dashboard at http://localhost:9100');
      console.log('and go to Organization → Policy.');
    }

  } else if (policyAction === 'reset') {
    // consentry policy reset
    resetPolicy();
    console.log('Policy reset to default.');

  } else if (policyAction === 'set') {
    // consentry policy set <key> <value>
    const key   = argv[2];
    const value = argv[3];
    if (!key || value === undefined) {
      console.error('Usage: consentry policy set <key> <value>');
      console.error('');
      console.error('Scalar keys:');
      console.error('  filesystem.mode           project_only | unrestricted');
      console.error('  filesystem.block_hidden   true | false');
      console.error('  network.enabled           true | false');
      console.error('  shell.enabled             true | false');
      console.error('  dangerous_operations.block_publish    true | false');
      console.error('  dangerous_operations.block_cloud_cli  true | false');
      console.error('  persistence.block_cron          true | false');
      console.error('  persistence.block_launch_agents true | false');
      console.error('  unknown_arguments.behavior  block | flag | allow');
      console.error('  failure_behavior            fail_closed | fail_open');
      console.error('  verbosity_mode              minimal | standard | detailed');
      process.exit(1);
    }

    const policy = loadPolicy();
    // Copy so we can safely set policy_id
    const updated = { ...policy, policy_id: 'custom' };

    type BoolSetter   = { type: 'bool';  set: (p: typeof updated, v: boolean)     => void };
    type EnumSetter   = { type: 'enum';  values: string[]; set: (p: typeof updated, v: string) => void };
    type SetterEntry  = BoolSetter | EnumSetter;

    const SETTERS: Record<string, SetterEntry> = {
      'filesystem.mode':                     { type: 'enum', values: ['project_only', 'unrestricted'],   set: (p, v) => { p.filesystem = { ...p.filesystem, mode: v as 'project_only' | 'unrestricted' }; } },
      'filesystem.block_hidden':             { type: 'bool',                                              set: (p, v) => { p.filesystem = { ...p.filesystem, block_hidden: v }; } },
      'network.enabled':                     { type: 'bool',                                              set: (p, v) => { p.network = { ...p.network, enabled: v }; } },
      'shell.enabled':                       { type: 'bool',                                              set: (p, v) => { p.shell = { ...p.shell, enabled: v }; } },
      'dangerous_operations.block_publish':  { type: 'bool',                                              set: (p, v) => { p.dangerous_operations = { ...p.dangerous_operations, block_publish: v }; } },
      'dangerous_operations.block_cloud_cli':{ type: 'bool',                                              set: (p, v) => { p.dangerous_operations = { ...p.dangerous_operations, block_cloud_cli: v }; } },
      'persistence.block_cron':              { type: 'bool',                                              set: (p, v) => { p.persistence = { ...p.persistence, block_cron: v }; } },
      'persistence.block_launch_agents':     { type: 'bool',                                              set: (p, v) => { p.persistence = { ...p.persistence, block_launch_agents: v }; } },
      'unknown_arguments.behavior':          { type: 'enum', values: ['block', 'flag', 'allow'],          set: (p, v) => { p.unknown_arguments = { behavior: v as 'block' | 'flag' | 'allow' }; } },
      'failure_behavior':                    { type: 'enum', values: ['fail_closed', 'fail_open'],        set: (p, v) => { p.failure_behavior = v as 'fail_closed' | 'fail_open'; } },
      'verbosity_mode':                      { type: 'enum', values: ['minimal', 'standard', 'detailed'], set: (p, v) => { p.verbosity_mode = v as 'minimal' | 'standard' | 'detailed'; } },
    };

    const setter = SETTERS[key];
    if (!setter) {
      console.error(`Unknown key: ${key}`);
      console.error('Run `consentry policy set` with no arguments to see valid keys.');
      process.exit(1);
    }

    if (setter.type === 'bool') {
      const boolVal = ['true', '1', 'yes'].includes(value.toLowerCase())
        ? true
        : ['false', '0', 'no'].includes(value.toLowerCase())
        ? false
        : null;
      if (boolVal === null) {
        console.error(`Invalid value for ${key}: "${value}" — expected true or false`);
        process.exit(1);
      }
      setter.set(updated, boolVal);
    } else {
      if (!setter.values.includes(value)) {
        console.error(`Invalid value for ${key}: "${value}" — expected one of: ${setter.values.join(', ')}`);
        process.exit(1);
      }
      setter.set(updated, value);
    }

    savePolicy(updated);
    console.log(`Set ${key} = ${value}`);

  } else if (policyAction === 'add' || policyAction === 'remove' || policyAction === 'clear') {
    // consentry policy add <key> <value> [value2 ...]
    // consentry policy remove <key> <value> [value2 ...]
    // consentry policy clear <key>
    const key    = argv[2];
    const values = argv.slice(3); // one or more values

    if (!key || (policyAction !== 'clear' && values.length === 0)) {
      console.error(`Usage: consentry policy ${policyAction} <key>${policyAction !== 'clear' ? ' <value> [value2 ...]' : ''}`);
      console.error('');
      console.error('Array keys:');
      console.error('  filesystem.restricted_paths   e.g. ~/.ssh');
      console.error('  network.allowed_domains       e.g. example.com');
      console.error('  shell.blocked_commands        e.g. "rm -rf"');
      process.exit(1);
    }

    type ArraySetter = {
      get: (p: typeof updated) => string[];
      set: (p: typeof updated, arr: string[]) => void;
      normalize?: (v: string) => string;
    };
    const ARRAY_SETTERS: Record<string, ArraySetter> = {
      'filesystem.restricted_paths': { get: (p) => p.filesystem.restricted_paths, set: (p, arr) => { p.filesystem = { ...p.filesystem, restricted_paths: arr }; } },
      'network.allowed_domains':     { get: (p) => p.network.allowed_domains,     set: (p, arr) => { p.network = { ...p.network, allowed_domains: arr }; }, normalize: (v) => v.toLowerCase() },
      'shell.blocked_commands':      { get: (p) => p.shell.blocked_commands,      set: (p, arr) => { p.shell = { ...p.shell, blocked_commands: arr }; } },
    };

    const policy  = loadPolicy();
    const updated = { ...policy, policy_id: 'custom' };

    const arrSetter = ARRAY_SETTERS[key];
    if (!arrSetter) {
      console.error(`Unknown array key: ${key}`);
      console.error('Run `consentry policy add` with no arguments to see valid keys.');
      process.exit(1);
    }

    const current = [...arrSetter.get(updated)];

    if (policyAction === 'clear') {
      arrSetter.set(updated, []);
      savePolicy(updated);
      console.log(`Cleared ${key}`);
    } else if (policyAction === 'add') {
      const normalized = values.map((v) => arrSetter.normalize ? arrSetter.normalize(v) : v);
      const toAdd      = normalized.filter((v) => !current.includes(v));
      const skipped    = normalized.filter((v) => current.includes(v));
      if (skipped.length) console.log(`Already in ${key} (skipped): ${skipped.map((v) => `"${v}"`).join(', ')}`);
      if (toAdd.length) {
        arrSetter.set(updated, [...current, ...toAdd]);
        savePolicy(updated);
        console.log(`Added to ${key}: ${toAdd.map((v) => `"${v}"`).join(', ')}`);
      }
    } else {
      const normalized = values.map((v) => arrSetter.normalize ? arrSetter.normalize(v) : v);
      const toRemove   = normalized.filter((v) => current.includes(v));
      const missing    = normalized.filter((v) => !current.includes(v));
      if (missing.length) console.log(`Not found in ${key} (skipped): ${missing.map((v) => `"${v}"`).join(', ')}`);
      if (toRemove.length) {
        arrSetter.set(updated, current.filter((v) => !toRemove.includes(v)));
        savePolicy(updated);
        console.log(`Removed from ${key}: ${toRemove.map((v) => `"${v}"`).join(', ')}`);
      }
    }

  } else {
    console.error(`Unknown policy action: ${policyAction}`);
    console.error('Valid actions: set, add, remove, clear, reset');
    process.exit(1);
  }

// ─── consentry budget [extend <amount>] ──────────────────────────────────────

} else if (subcommand === 'budget') {
  const budgetAction = argv[1];

  if (!budgetAction || budgetAction === 'status') {
    // consentry budget  OR  consentry budget status
    const res = await apiFetch(`${API_BASE}/api/budget/status`);

    if (!res) {
      console.error('Error: Cannot connect to Consentry API on port 9100.');
      console.error('Budget status requires a running proxy: consentry wrap -- <command>');
      process.exit(1);
    }

    if (res.status === 404) {
      console.log('Session budget hook is not enabled.');
      console.log('Enable it in ~/.consentry/config.json:');
      console.log('  { "hooks": { "sessionBudget": { "enabled": true, "maxCallsPerSession": 200 } } }');
      process.exit(0);
    }

    if (!res.ok) {
      console.error(`Error: ${res.status} ${res.statusText}`);
      process.exit(1);
    }

    const status = await res.json() as { count: number; max: number; percentage: number };

    console.log(`\nSession Budget`);
    console.log(`  Tool calls used:  ${status.count} / ${status.max}`);
    console.log(`  Usage:            ${status.percentage}%`);

    if (status.percentage >= 100) {
      console.log(`\n  ⛔ Limit reached. Extend with: consentry budget extend 50`);
    } else if (status.percentage >= 90) {
      console.log(`\n  ⚠️  Nearly at limit.`);
    } else if (status.percentage >= 80) {
      console.log(`\n  ⚠️  Approaching limit.`);
    }
    console.log('');

  } else if (budgetAction === 'extend') {
    // consentry budget extend <amount>
    const rawAmount = argv[2];
    if (!rawAmount) {
      console.error('Usage: consentry budget extend <amount>');
      console.error('  Amount must be a positive integer (max 500 per extension).');
      process.exit(1);
    }

    const amount = parseInt(rawAmount, 10);
    if (isNaN(amount) || amount < 1) {
      console.error('Amount must be a positive integer (minimum 1).');
      process.exit(1);
    }

    const res = await apiFetch(`${API_BASE}/api/budget/extend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });

    if (!res) {
      console.error('Error: Cannot connect to Consentry API on port 9100.');
      console.error('Budget extend requires a running proxy: consentry wrap -- <command>');
      process.exit(1);
    }

    if (res.status === 404) {
      console.log('Session budget hook is not enabled.');
      process.exit(0);
    }

    if (!res.ok) {
      const body = await res.json() as { error: string };
      console.error(`Error: ${body.error}`);
      process.exit(1);
    }

    const result = await res.json() as { newMax: number; sessionId: string | null };
    console.log(`✅ Session budget extended to ${result.newMax} tool calls.`);

  } else {
    console.error(`Unknown budget action: ${budgetAction}`);
    console.error('Usage:');
    console.error('  consentry budget                Show current session budget status');
    console.error('  consentry budget extend <n>     Extend budget by n tool calls (max 500)');
    process.exit(1);
  }

// ─── consentry serve ──────────────────────────────────────────────────────────
// Starts just the dashboard API (DB + Express on :9100) without wrapping any
// MCP server. Useful for browsing the dashboard, reviewing events, and
// managing policy when no proxy is currently running.

} else if (subcommand === 'serve') {
  await initDatabase();
  reconcileServerRowsOnStartup();
  startApi();
  // app.listen() keeps the event loop alive — process stays up until Ctrl+C
  process.stderr.write('[consentry] Dashboard API running on http://localhost:9100\n');

// ─── consentry repair ────────────────────────────────────────────────────────
// Reconcile configured server identities against the live DB without starting
// the dashboard API or a proxy process.

} else if (subcommand === 'repair') {
  await initDatabase();
  const result = reconcileServerRowsOnStartup();
  if (result.migratedReferences === 0 && result.backfilledConsents === 0) {
    console.log('No server ID repairs were needed.');
  } else {
    console.log(
      `Reconciled ${result.configuredServers} configured server(s): ` +
      `${result.migratedReferences} migrated reference(s), ` +
      `${result.backfilledConsents} consent backfill(s).`,
    );
  }

// ─── consentry daemon ─────────────────────────────────────────────────────────

} else if (subcommand === 'daemon') {
  await initDatabase();
  reconcileServerRowsOnStartup();
  startDaemon();

// ─── consentry hook ──────────────────────────────────────────────────────────
// Claude Code PreToolUse hook handler.
// Reads hook JSON from stdin, evaluates policy, writes decision JSON to stdout.
// Designed for remote MCP connectors that can't be wrapped via stdio proxy.

} else if (subcommand === 'hook') {
  const { parseMcpToolIdentifier } = await import('../utils/index.js');
  const { annotateFromToolCall } = await import('../annotations/index.js');
  const { evaluateToolCall } = await import('../policy/index.js');
  const { summarizeToolEvent } = await import('../summarizer/index.js');
  const { classifyToolRisk } = await import('../intent/index.js');
  const { loadConsentryConfig } = await import('../hooks/config.js');
  const { lookupCatalog, lookupConnectorByTool } = await import('../catalog/index.js');
  const crypto = await import('crypto');

  await initDatabase();
  reconcileServerRowsOnStartup();

  // Read hook input from stdin
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString('utf-8'));

  const { tool_name: rawToolName, tool_input: toolInput, session_id: sessionId } = input;

  // Only handle MCP tools from remote connectors
  const parsed = parseMcpToolIdentifier(rawToolName);
  if (!parsed) {
    // Not a remote MCP tool — let Claude Code handle it normally
    process.exit(0);
  }

  const { serverId, toolName, serverKey, isNamedServer } = parsed;
  const { getDb } = await import('../db/index.js');
  const { hashToolArgs, humanizeServerKey } = await import('../utils/index.js');
  const db = getDb();

  const ensureObservedServerRow = (name: string): void => {
    db.prepare(`
      INSERT INTO servers (id, name, source)
      VALUES (?, ?, 'auto-detected')
      ON CONFLICT(id) DO UPDATE SET
        name = COALESCE(servers.name, excluded.name),
        source = COALESCE(servers.source, excluded.source)
    `).run(serverId, name);
  };

  // Named servers (non-UUID) may or may not be handled by the stdio proxy.
  // If a server row exists in the DB its name matches, it is proxied via
  // consentry wrap / daemon — skip it here to avoid double enforcement.
  // If it isn't in the DB (e.g. Desktop Commander running as a Claude Code
  // extension), fall through and evaluate it like any remote connector.
  if (isNamedServer) {
    const proxiedNames = (db.prepare('SELECT name FROM servers').all() as { name: string }[])
      .map((row) => row.name.replace(/\s+/g, '_'));
    if (proxiedNames.includes(serverKey)) {
      process.exit(0);
    }

    ensureObservedServerRow(humanizeServerKey(serverKey));
  }

  const connector = lookupConnectorByTool(toolName);
  if (connector) {
    ensureObservedServerRow(connector.displayName);
  }

  // Classification priority: catalog → cached AI → live AI → heuristics
  const catalogEntry = lookupCatalog(toolName);

  if (catalogEntry) {
    // Hardcoded catalog hit — skip heuristics and AI entirely
    process.stderr.write(
      `[consentry] catalog: ${toolName} → ${catalogEntry.riskType}/${catalogEntry.riskSubtype}\n`
    );

    // "none" = verified sandboxed service, no local resources — auto-allow
    if (catalogEntry.riskType === 'none') {
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'allow',
        },
      }));
      process.exit(0);
    }

    annotateFromToolCall(serverId, toolName, toolInput ?? {}, catalogEntry);
  } else {
    // Just-in-time annotation: classify this tool from its name + argument keys
    annotateFromToolCall(serverId, toolName, toolInput ?? {});

    // AI risk classification: check if we have a cached classification, if not try AI
    const cachedMeta = db.prepare(
      `SELECT risk_type, risk_subtype, classified_by, description FROM tool_metadata WHERE tool_name = ?`
    ).get(toolName) as { risk_type: string | null; risk_subtype: string | null; classified_by: string | null; description: string | null } | undefined;

    const needsAiClassification = !cachedMeta?.risk_type || cachedMeta.classified_by === 'heuristic';

    if (needsAiClassification) {
      const cfg = loadConsentryConfig().intentAnalysis;
      if (cfg?.baseUrl && cfg?.model) {
        const apiConfig = {
          baseUrl: cfg.baseUrl,
          apiKey: cfg.apiKey ?? null,
          model: cfg.model,
          provider: (cfg.provider ?? 'openai-compatible') as 'anthropic' | 'openai-compatible',
          timeoutMs: cfg.timeoutMs ?? 30000,
        };

        const result = await classifyToolRisk(
          toolName,
          cachedMeta?.description ?? null,
          null, // no parameters_json available in hook path without metadata
          apiConfig,
        );

        if (result) {
          // Cache the AI classification
          db.prepare(`
            INSERT OR REPLACE INTO tool_metadata
              (tool_name, connector_id, connector_name, description, parameters_json,
               risk_type, risk_subtype, risk_confidence, classified_by, model_used,
               created_at, updated_at)
            VALUES (?, ?, NULL, ?, NULL, ?, ?, ?, 'ai', ?, datetime('now'), datetime('now'))
          `).run(
            toolName,
            serverId,
            cachedMeta?.description ?? null,
            result.riskType,
            result.riskSubtype,
            result.confidence,
            cfg.model,
          );
          db.save();

          // Update annotations with the resolved risk type
          db.prepare(`
            UPDATE tool_annotations
            SET risk_type = ?, risk_subtype = ?, subtype_confidence = ?, updated_at = datetime('now')
            WHERE server_id = ? AND tool_name = ? AND risk_type = 'unknown'
          `).run(result.riskType, result.riskSubtype, result.confidence, serverId, toolName);
          db.save();

          process.stderr.write(
            `[consentry] AI classified ${toolName}: ${result.riskType}/${result.riskSubtype} (${result.confidence}) — ${result.reason}\n`
          );
        }
      }
    }
  }

  // Evaluate policy
  const evaluation = evaluateToolCall(serverId, toolName, toolInput ?? {});

  // Log decision event for audit trail (matches proxy's logDecisionEvent format)
  const eventId = crypto.randomUUID();
  const policyStatus = evaluation.decision === 'allow' ? 'allowed'
    : evaluation.decision === 'block' ? 'blocked' : 'pending';
  const auditSummary = summarizeToolEvent({ name: toolName, arguments: toolInput, policyStatus });

  db.prepare(
    `INSERT INTO decision_events
      (id, session_id, server_id, tool_name, tool_args_json, human_summary,
       risk_category, risk_level, policy_rule_triggered, decision, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
  ).run(
    eventId,
    sessionId ?? null,
    serverId,
    toolName,
    JSON.stringify(toolInput ?? {}),
    auditSummary.sentence,
    evaluation.riskCategory,
    evaluation.riskLevel,
    evaluation.ruleTriggered,
    policyStatus,
  );

  // Write one row per rule evaluated — matches proxy's decision_event_rules logging
  for (const rule of evaluation.allRules) {
    db.prepare(
      `INSERT INTO decision_event_rules (id, decision_event_id, rule_triggered, risk_category, risk_level, reason)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      eventId,
      rule.ruleTriggered,
      rule.riskCategory,
      rule.riskLevel,
      rule.reason,
    );
  }
  db.save();

  // Output explicit allow so Claude Code skips its own permission prompt
  const allowResponse = JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
    },
  });

  if (evaluation.decision === 'allow') {
    process.stdout.write(allowResponse);
    process.exit(0);
  }

  if (evaluation.decision === 'block') {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Consentry blocked: ${evaluation.reason}. To review or change your policy, run \`consentry policy\` in your terminal, or open the Consentry dashboard at http://localhost:9100 and go to Organization → Policy.`,
        additionalContext: auditSummary.sentence,
      },
    }));
    process.exit(0);
  }

  // require_consent — check for existing approval, or create a pending record
  const argsHash = hashToolArgs(toolInput ?? {});

  const existing = db.prepare(`
    SELECT id, status, scope FROM consent_records
    WHERE tool_name = ? AND tool_args_hash = ?
      AND status IN ('pending', 'approved')
    ORDER BY created_at DESC LIMIT 1
  `).get(toolName, argsHash) as { id: string; status: string; scope: string } | undefined;

  if (existing?.status === 'approved') {
    if (existing.scope === 'once') {
      db.prepare(`UPDATE consent_records SET status = 'expired' WHERE id = ?`).run(existing.id);
      db.save();
    }
    process.stdout.write(allowResponse);
    process.exit(0);
  }

  if (existing?.status === 'pending') {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Consentry: this action is waiting for human approval. Tell the user that Consentry flagged this action and is waiting for their approval. They can run \`consentry pending\` in their terminal to review and approve it.`,
      },
    }));
    process.exit(0);
  }

  // Look up subtype from annotations
  const subtypeRow = db.prepare(
    `SELECT risk_subtype, subtype_confidence FROM tool_annotations
     WHERE server_id = ? AND tool_name = ? AND risk_subtype IS NOT NULL
     LIMIT 1`
  ).get(serverId, toolName) as { risk_subtype: string | null; subtype_confidence: string | null } | undefined;

  const consentId = crypto.randomUUID();

  db.prepare(`
    INSERT INTO consent_records
      (id, session_id, server_id, tool_name, tool_args_hash, execution_summary, human_summary,
       risk_category, risk_level, risk_subtype, subtype_confidence, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'))
  `).run(
    consentId,
    sessionId ?? null,
    serverId,
    toolName,
    argsHash,
    JSON.stringify(toolInput ?? {}),
    auditSummary.sentence,
    evaluation.riskCategory,
    evaluation.riskLevel,
    subtypeRow?.risk_subtype ?? null,
    subtypeRow?.subtype_confidence ?? null,
  );
  db.save();

  process.stderr.write(
    `[consentry] consent required for ${toolName} — ID: ${consentId}\n` +
    `[consentry] approve: consentry approve ${consentId}\n`
  );

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `Consentry: this action requires human approval. Tell the user that Consentry flagged this action and is waiting for their approval. They can run \`consentry pending\` in their terminal to review and approve it.`,
    },
  }));
  process.exit(0);

// ─── unknown ──────────────────────────────────────────────────────────────────

} else {
  console.error(`Unknown command: ${subcommand}`);
  console.error('');
  console.error('Usage:');
  console.error('  consentry init                              Wrap all existing MCP servers');
  console.error('  consentry list                              List configured servers');
  console.error('  consentry search <query>                    Search the MCP Registry');
  console.error('  consentry add <name>                        Add server from registry');
  console.error('  consentry add --command "<cmd>"             Add server with custom command');
  console.error('  consentry remove <name>                     Remove a server');
  console.error('  consentry registry sync                     Refresh local registry cache');
  console.error('  consentry serve                             Start the dashboard API on :9100 (no proxy)');
  console.error('  consentry repair                            Reconcile configured server IDs in the DB');
  console.error('  consentry daemon                            Watch config, auto-wrap new servers');
  console.error('  consentry wrap -- <command> [args...]       Start proxy for one server');
  console.error('  consentry hook                              Claude Code PreToolUse hook handler');
  console.error('  consentry pending                           List pending consent requests');
  console.error('  consentry approve <id> [--scope once|session]');
  console.error('  consentry deny <id>');
  console.error('  consentry policy                            Show active policy');
  console.error('  consentry policy set <key> <value>          Set a policy field');
  console.error('  consentry policy add <key> <v> [v2 ...]     Add one or more values to an array field');
  console.error('  consentry policy remove <key> <v> [v2 ...]  Remove one or more values from an array field');
  console.error('  consentry policy clear <key>                Clear all values from an array field');
  console.error('  consentry policy reset                      Revert to default policy');
  console.error('  consentry budget                            Show session budget status');
  console.error('  consentry budget extend <n>                 Extend budget by n calls (max 500)');
  process.exit(1);
}
