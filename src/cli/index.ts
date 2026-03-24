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
} from '../config/index.js';
import { search, syncRegistryCache, cacheInfo, getRunCommand } from '../registry/index.js';
import readline from 'readline';
import { initDatabase } from '../db/index.js';

const API_BASE = 'http://localhost:9100';
const argv = process.argv.slice(2); // drop 'node' and script path
const subcommand = argv[0];

// Wraps fetch with a friendly error for when the proxy isn't running
async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    console.error('Error: Cannot connect to Consentry API on port 9100.');
    console.error('Is the proxy running?  consentry wrap -- <command>');
    process.exit(1);
  }
}

// Simple interactive prompt helper
function ask(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (ans) => { rl.close(); resolve(ans); });
  });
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

  const removed = removeClaudeDesktopServer(name);
  if (!removed) {
    console.error(`Failed to remove "${name}".`);
    process.exit(1);
  }

  if (underlyingCmd) deleteServerRecords(underlyingCmd);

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

  const res = await apiFetch(`${API_BASE}/api/consent/${id}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`Error ${res.status}: ${body}`);
    process.exit(1);
  }

  const result = await res.json() as { id: string; status: string; scope: string };
  console.log(`✅ Approved (${result.scope}): ${result.id}`);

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

  if (!res.ok) {
    const body = await res.text();
    console.error(`Error ${res.status}: ${body}`);
    process.exit(1);
  }

  const result = await res.json() as { id: string; status: string };
  console.log(`🚫 Denied: ${result.id}`);

// ─── consentry budget [extend <amount>] ──────────────────────────────────────

} else if (subcommand === 'budget') {
  const budgetAction = argv[1];

  if (!budgetAction || budgetAction === 'status') {
    // consentry budget  OR  consentry budget status
    const res = await apiFetch(`${API_BASE}/api/budget/status`);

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

// ─── consentry daemon ─────────────────────────────────────────────────────────

} else if (subcommand === 'daemon') {
  await initDatabase();
  startDaemon();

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
  console.error('  consentry daemon                            Watch config, auto-wrap new servers');
  console.error('  consentry wrap -- <command> [args...]       Start proxy for one server');
  console.error('  consentry pending                           List pending consent requests');
  console.error('  consentry approve <id> [--scope once|session]');
  console.error('  consentry deny <id>');
  console.error('  consentry budget                            Show session budget status');
  console.error('  consentry budget extend <n>                 Extend budget by n calls (max 500)');
  process.exit(1);
}
