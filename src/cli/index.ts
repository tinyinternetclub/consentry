#!/usr/bin/env node
import fs from 'fs';
import os from 'os';
import path from 'path';
import { startProxy } from '../proxy/index.js';
import { startApi } from '../api/index.js';
import type { ClassifyDiagnostic } from '../intent/index.js';
import {
  wrapAllClaudeDesktop,
  listClaudeDesktopServers,
  isWrapped,
  unwrappedCommand,
  unwrappedArgs,
  promptClientRestart,
  startDaemon,
  reconcileConfiguredServerRows,
  detectOpenClawConfigPath,
  wrapAllOpenClaw,
  inspectClientConfigurations,
} from '../config/index.js';
import {
  isMacOS,
  installLaunchAgent,
  uninstallLaunchAgent,
  printLaunchAgentLoadInstructions,
} from '../launchagent/index.js';

import {
  computePendingConsentExpiresAtSql,
  expireStaleConsentRequests,
  getEffectiveConsentStatusCase,
  initDatabase,
  reconcileConsentReferences,
  getDbPath,
} from '../db/index.js';
import { loadConsentryConfig } from '../hooks/config.js';
import {
  formatPauseRemaining,
  getPauseStatus,
  parsePauseDuration,
  pauseConsentry,
  resumeConsentry,
} from '../pause/index.js';
import { computeServerId, humanizeServerKey, readJsonFile, resolveRemoteConnectorDisplayName } from '../utils/index.js';
import type { ReconcileServerRowsResult } from '../config/index.js';

const API_BASE = 'http://localhost:9100';
const HOOK_DEBUG_LOG_PATH = path.join(os.homedir(), '.consentry', 'hook-debug.log');
const argv = process.argv.slice(2); // drop 'node' and script path
const subcommand = argv[0];

// Turn an AI-classification failure into a short, user-facing note explaining
// why a tool could not be classified, so the consent surface can show it.
function describeClassifyDiagnostic(d: ClassifyDiagnostic | null): string {
  if (!d) return 'classifier unavailable';
  switch (d.stage) {
    case 'http':
      if (d.status === 401 || d.status === 403) return `auth rejected (HTTP ${d.status}) — check your API key`;
      if (d.status === 402) return 'API returned 402 — out of credits';
      if (d.status === 404) return `model not found (HTTP 404) — is it pulled/available?`;
      if (d.status === 429) return 'rate limited (HTTP 429)';
      return `provider error (HTTP ${d.status ?? '?'})`;
    case 'timeout': return 'classification timed out';
    case 'network': return 'could not reach the classifier (network/connection error)';
    case 'parse': return 'classifier returned an unreadable response';
    case 'invalid': return 'classifier returned an out-of-taxonomy result';
    default: return 'classification failed';
  }
}

function clientSurfaceLabel(value: string): string {
  switch (value) {
    case 'claude_desktop': return 'Claude Desktop';
    case 'openclaw_agent': return 'OpenClaw';
    case 'picoclaw': return 'PicoClaw';
    case 'zeroclaw': return 'ZeroClaw';
    default: return value;
  }
}

function configSourceLabel(value: string): string {
  switch (value) {
    case 'claude_desktop_config': return 'Claude Desktop config';
    case 'openclaw_config': return 'OpenClaw config';
    case 'picoclaw_config': return 'PicoClaw config';
    case 'zeroclaw_config': return 'ZeroClaw config';
    default: return value;
  }
}

function inferredProtectionStatus(server: {
  entry: { command?: string; args?: string[] };
  supportsWrapping: boolean;
  policyEnforcementPath: string;
}): string {
  if (isWrapped(server.entry)) return 'protected via Consentry proxy';
  if (server.supportsWrapping) return 'detected but not wrapped yet';
  if (server.policyEnforcementPath === 'client_managed') return 'client-managed wiring required';
  return 'unknown';
}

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

function appendHookDebugLog(entry: Record<string, unknown>): void {
  try {
    fs.mkdirSync(path.dirname(HOOK_DEBUG_LOG_PATH), { recursive: true });
    fs.appendFileSync(
      HOOK_DEBUG_LOG_PATH,
      JSON.stringify({ logged_at: new Date().toISOString(), ...entry }) + '\n',
      'utf8',
    );
  } catch {
    // Best-effort diagnostics only — never break hook execution on log failure.
  }
}

function normalizeNamedServerKey(name: string): string {
  return name.trim().toLowerCase().replace(/[\s_]+/g, "-");
}

function canonicalNamedServerKeys(name: string): Set<string> {
  const normalized = normalizeNamedServerKey(name);
  const canonical = new Set<string>([normalized]);
  const stripped = normalized.replace(/(?:-(?:vault|mcp|server))+$/g, "");
  if (stripped) canonical.add(stripped);
  return canonical;
}

function printAiConfigurationGuidance(): void {
  const cfg = loadConsentryConfig();
  const intentAnalysis = cfg.intentAnalysis;

  if (intentAnalysis?.baseUrl && intentAnalysis.model) {
    const providerLabel =
      intentAnalysis.baseUrl.includes('11434')
        ? 'Ollama'
        : intentAnalysis.provider === 'anthropic'
          ? 'Anthropic'
          : 'OpenAI-compatible';
    console.log(
      `\nAI classification — configured (${providerLabel}, ${intentAnalysis.model}).`,
    );
    console.log(
      'Consentry will use the catalog first, then AI for tools that are not yet classified.',
    );
    return;
  }

  console.log('\nAI classification — not configured yet.');
  console.log(
    'Consentry now expects AI classification to be available for tools that are missing from the built-in catalog.',
  );
  console.log(
    'Recommended: use Ollama at http://localhost:11434/v1 with a local model, or configure any OpenAI-compatible / Anthropic provider from the dashboard Settings screen.',
  );
}

function printPauseStatus(): void {
  const pause = getPauseStatus();
  if (pause.active) {
    console.log(
      `Consentry is paused for ${formatPauseRemaining(pause.remainingMs)} (until ${pause.until.toLocaleString()}).`,
    );
  } else {
    console.log('Consentry is active.');
  }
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
  try { reconcileConsentReferences(); } catch { /* non-critical startup reconciliation */ }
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
  try {
    const openClawConfigPath = detectOpenClawConfigPath();
    if (!openClawConfigPath) {
      console.log('\nOpenClaw — no config detected.');
    } else {
      const result = wrapAllOpenClaw(openClawConfigPath);
      if (result.wrapped.length > 0) {
        console.log(`\nOpenClaw — wrapped ${result.wrapped.length} server(s):`);
        for (const name of result.wrapped) console.log(`  ✓ ${name}`);
        didWrapAnything = true;
      } else if (result.alreadyWrapped.length > 0) {
        console.log(`\nOpenClaw — all ${result.alreadyWrapped.length} server(s) already wrapped.`);
      } else {
        console.log('\nOpenClaw — no servers configured.');
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`\nOpenClaw — skipped: ${msg}`);
  }



  if (didWrapAnything) {
    await promptClientRestart();
  } else {
    console.log('\nNothing to do.');
  }

  console.log('\nTip: Run "consentry daemon" to auto-wrap any new MCP servers added in the future.');
  console.log('     For persistent protection, add it to your shell profile or a LaunchAgent.');
  printAiConfigurationGuidance();

// ─── consentry validate ──────────────────────────────────────────────────────

} else if (subcommand === 'validate') {
  const asJson = argv.includes('--json');
  const inspections = inspectClientConfigurations();

  if (asJson) {
    console.log(JSON.stringify(inspections, null, 2));
    process.exit(0);
  }

  console.log('\nClient integration validation:\n');

  for (const inspection of inspections) {
    const clientLabel = clientSurfaceLabel(inspection.clientSurface);
    const sourceLabel = configSourceLabel(inspection.configSource);
    console.log(`  ${clientLabel}`);
    console.log(`    Source:   ${sourceLabel}`);
    console.log(`    Config:   ${inspection.configPath ?? 'not detected'}`);
    console.log(`    Wrapping: ${inspection.supportsWrapping ? 'supported' : 'not supported'}`);
    console.log(`    Path:     ${inspection.defaultPolicyEnforcementPath}`);

    if (inspection.parseError) {
      console.log(`    Status:   parse failed (${inspection.parseError})`);
      console.log('');
      continue;
    }

    if (!inspection.configPath) {
      console.log('    Status:   config not found on this machine');
      console.log('');
      continue;
    }

    if (inspection.servers.length === 0) {
      console.log('    Status:   config detected, no MCP servers found');
      console.log('');
      continue;
    }

    console.log(`    Servers:  ${inspection.servers.length}`);
    for (const server of inspection.servers) {
      const key = server.agentName ? `${server.agentName}/${server.name}` : server.name;
      const target = server.entry.command ?? server.entry.url ?? server.command;
      console.log(`      - ${key}`);
      console.log(`        target:      ${target}`);
      console.log(`        integration: ${server.integrationType}`);
      console.log(`        status:      ${inferredProtectionStatus(server)}`);
    }
    console.log('');
  }

  console.log('Next step: trigger one real tool call in the client you care about, then confirm it appears in Consentry activity or pending approvals.');
  printAiConfigurationGuidance();

// ─── consentry list ───────────────────────────────────────────────────────────

} else if (subcommand === 'list') {
  const verbose = argv.includes('--verbose') || argv.includes('-v');
  const toolsIndex = argv.indexOf('--tools');
  const toolsServerName = toolsIndex !== -1 ? argv[toolsIndex + 1] : null;

  const servers = listClaudeDesktopServers();
  const names = Object.keys(servers);

  if (toolsServerName) {
    if (!names.includes(toolsServerName)) {
      console.error(`Server "${toolsServerName}" not found. Available: ${names.join(', ')}`);
      process.exit(1);
    }
    await initDatabase();
    const { getDb } = await import('../db/index.js');
    const db = getDb();
    const entry = servers[toolsServerName];
    const wrapped = isWrapped(entry);
    const cmd = wrapped ? unwrappedCommand(entry)! : entry.command;
    const cmdArgs = wrapped ? unwrappedArgs(entry) : (entry.args ?? []);
    if (!cmd) {
      console.error(`Server "${toolsServerName}" does not expose a local stdio command in this config format.`);
      process.exit(1);
    }
    const serverId = computeServerId(cmd, cmdArgs);
    const tools = db.prepare(
      `SELECT DISTINCT tool_name, risk_type, risk_subtype FROM tool_annotations WHERE server_id = ? ORDER BY tool_name`
    ).all(serverId) as Array<{ tool_name: string; risk_type: string | null; risk_subtype: string | null }>;
    if (tools.length === 0) {
      console.log(`\n  No tool data for "${toolsServerName}" yet. Run the server once to populate its tool list.\n`);
    } else {
      console.log(`\n  Tools for "${toolsServerName}" (${tools.length}):\n`);
      for (const t of tools) {
        const risk = t.risk_type ?? 'unknown';
        const sub = t.risk_subtype ? ` / ${t.risk_subtype}` : '';
        console.log(`    ${t.tool_name.padEnd(30)} ${risk}${sub}`);
      }
      console.log('');
    }
  } else if (names.length === 0) {
    console.log('No servers configured.');
  } else {
    if (verbose) await initDatabase();
    const db = verbose ? (await import('../db/index.js')).getDb() : null;

    console.log(`\nConfigured servers (${names.length}):\n`);
    for (const name of names) {
      const entry = servers[name];
      const wrapped = isWrapped(entry);
      const underlying = wrapped ? unwrappedCommand(entry) : null;
      const underlyingArgs = wrapped ? unwrappedArgs(entry) : (entry.args ?? []);

      const displayCmd = underlying
        ? `${underlying} ${underlyingArgs.join(' ')}`.trim()
        : `${entry.command ?? '(non-stdio MCP server)'} ${(entry.args ?? []).join(' ')}`.trim();

      const status = wrapped ? '✓ wrapped' : '⚠ not wrapped';
      console.log(`  ${name}`);
      console.log(`    Command: ${displayCmd}`);
      console.log(`    Status:  ${status}`);

      if (verbose && db) {
        const cmd = underlying ?? entry.command;
        const cmdArgs = underlying ? underlyingArgs : (entry.args ?? []);
        if (!cmd) {
          console.log(`    Tools:   unavailable for non-stdio MCP server entries`);
          continue;
        }
        const serverId = computeServerId(cmd, cmdArgs);
        const riskCounts = db.prepare(
          `SELECT risk_type, COUNT(*) as count FROM tool_annotations WHERE server_id = ? GROUP BY risk_type`
        ).all(serverId) as Array<{ risk_type: string | null; count: number }>;
        const totalTools = riskCounts.reduce((sum, r) => sum + r.count, 0);
        const callCount = (db.prepare(
          `SELECT COUNT(*) as count FROM decision_events WHERE server_id = ? AND date(timestamp, 'localtime') = date('now', 'localtime')`
        ).get(serverId) as { count: number })?.count ?? 0;
        if (totalTools > 0) {
          const riskSummary = riskCounts.map(r => `${r.count} ${r.risk_type ?? 'unknown'}`).join(', ');
          console.log(`    Tools:   ${totalTools} (${riskSummary})`);
        }
        if (callCount > 0) {
          console.log(`    Today:   ${callCount} call${callCount === 1 ? '' : 's'}`);
        }
      }
    }
    console.log('');
  }

// ─── consentry pending ────────────────────────────────────────────────────────

} else if (subcommand === 'pending') {
  const res = await apiFetch(`${API_BASE}/api/consent/pending`);
  if (!res) {
    // API not running — fall back to direct DB query
    await initDatabase();
    const { getDb } = await import('../db/index.js');
    const db = getDb();
    const dbRecords = db.prepare(
      `SELECT *, ${getEffectiveConsentStatusCase()} as effective_status
       FROM consent_records
       WHERE ${getEffectiveConsentStatusCase()} = 'pending'
       ORDER BY created_at DESC`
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
    expires_at: string | null;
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

// ─── consentry activity ──────────────────────────────────────────────────────

} else if (subcommand === 'activity') {
  const sinceIndex = argv.indexOf('--since');
  const sinceDuration = sinceIndex !== -1 ? argv[sinceIndex + 1] : '24h';
  const agentIndex = argv.indexOf('--agent');
  const agentFilter = agentIndex !== -1 ? argv[agentIndex + 1] : undefined;
  const serverIndex = argv.indexOf('--server');
  const serverFilter = serverIndex !== -1 ? argv[serverIndex + 1] : undefined;
  const resolutionIndex = argv.indexOf('--resolution');
  const resolutionFilter = resolutionIndex !== -1 ? argv[resolutionIndex + 1] : undefined;
  const jsonOutput = argv.includes('--json');

  function parseDuration(input: string): string {
    const match = input.match(/^(\d+)(h|d)$/);
    if (!match) {
      console.error(`Invalid duration: "${input}". Use format like 24h, 48h, 7d`);
      process.exit(1);
    }
    const value = parseInt(match[1], 10);
    const unit = match[2];
    const ms = unit === 'h' ? value * 3600_000 : value * 86400_000;
    return new Date(Date.now() - ms).toISOString();
  }

  const sinceIso = parseDuration(sinceDuration);
  const queryParams = new URLSearchParams({ date_from: sinceIso, limit: '50', sort_by: 'timestamp', sort_dir: 'desc' });
  if (agentFilter) queryParams.set('agent_name', agentFilter);
  if (serverFilter) queryParams.set('server_name', serverFilter);
  if (resolutionFilter) queryParams.set('resolution', resolutionFilter);

  const res = await apiFetch(`${API_BASE}/api/events?${queryParams}`);

  let events: Array<Record<string, unknown>> = [];

  if (!res) {
    await initDatabase();
    const { getDb } = await import('../db/index.js');
    const db = getDb();
    const conditions: string[] = ['timestamp >= ?'];
    const params: unknown[] = [sinceIso];
    if (agentFilter) { conditions.push('agent_name = ?'); params.push(agentFilter); }
    if (serverFilter) { conditions.push("server_id IN (SELECT id FROM servers WHERE name = ?)"); params.push(serverFilter); }
    if (resolutionFilter) {
      const mapped = resolutionFilter === 'allow' ? 'allowed' : resolutionFilter === 'block' ? 'blocked' : resolutionFilter;
      conditions.push('decision = ?'); params.push(mapped);
    }
    events = db.prepare(
      `SELECT tool_name, agent_name, decision, timestamp, risk_level, server_id
       FROM decision_events
       WHERE ${conditions.join(' AND ')}
       ORDER BY timestamp DESC LIMIT 50`
    ).all(...params) as Array<Record<string, unknown>>;
  } else if (!res.ok) {
    console.error(`Error: ${res.status} ${res.statusText}`);
    process.exit(1);
  } else {
    const body = await res.json() as { events: Array<Record<string, unknown>> };
    events = body.events ?? [];
  }

  if (jsonOutput) {
    console.log(JSON.stringify(events, null, 2));
    process.exit(0);
  }

  const allowed = events.filter(e => {
    const r = (e.resolution as string) ?? (e.decision as string) ?? '';
    return r.startsWith('allow') || r === 'allowed' || r === 'allowed_once' || r === 'allowed_session';
  }).length;
  const blocked = events.filter(e => {
    const r = (e.resolution as string) ?? (e.decision as string) ?? '';
    return r === 'blocked' || r === 'deny' || r === 'denied';
  }).length;
  const pending = events.filter(e => {
    const r = (e.resolution as string) ?? (e.decision as string) ?? '';
    return r === 'pending' || r === 'require_consent';
  }).length;

  console.log(`\nLast ${sinceDuration}: ${allowed} allowed · ${blocked} blocked · ${pending} pending\n`);

  if (events.length === 0) {
    console.log('  No activity in this period.');
  } else {
    console.log('  TIME        STATUS  TOOL                           AGENT');
    for (const e of events) {
      const ts = new Date(e.timestamp as string);
      const time = ts.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const resolution = (e.resolution as string) ?? (e.decision as string) ?? 'pending';
      let icon = '⏳';
      if (resolution.startsWith('allow') || resolution === 'allowed' || resolution === 'allowed_once' || resolution === 'allowed_session') icon = '✓';
      else if (resolution === 'blocked' || resolution === 'deny' || resolution === 'denied') icon = '✗';
      const tool = ((e.tool_name as string) ?? 'unknown').slice(0, 30).padEnd(30);
      const agent = (e.agent_name as string) ?? 'unknown';
      console.log(`  ${time}    ${icon}       ${tool} ${agent}`);
    }
  }
  console.log('');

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
    reconcileConsentReferences({ consentId: id });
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
    reconcileConsentReferences({ consentId: id });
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

// ─── consentry pause/resume/status ────────────────────────────────────────────

} else if (subcommand === 'pause') {
  const durationArg = argv[1] ?? '6h';
  const durationMs = parsePauseDuration(durationArg);
  if (!durationMs) {
    console.error('Usage: consentry pause [duration]');
    console.error('Examples: consentry pause 30m, consentry pause 2h, consentry pause 1d');
    process.exit(1);
  }

  const pause = pauseConsentry(durationMs);
  console.log(
    `Consentry paused for ${formatPauseRemaining(pause.remainingMs)} (until ${pause.until.toLocaleString()}).`,
  );
  console.log('Policy checks and approval prompts will be bypassed until then.');

} else if (subcommand === 'resume') {
  resumeConsentry();
  console.log('Consentry resumed.');

} else if (subcommand === 'status') {
  printPauseStatus();

// ─── consentry serve ──────────────────────────────────────────────────────────
// Starts just the dashboard API (DB + Express on :9100) without wrapping any
// MCP server. Useful for browsing the dashboard, reviewing events, and
// managing policy when no proxy is currently running.

} else if (subcommand === 'serve') {
  // Surface which DB we're reading up front — without this, launching without
  // CONSENTRY_DB_PATH silently falls back to the default DB and the dashboard
  // looks empty, which is confusing to debug.
  process.stderr.write(`[consentry] Using DB: ${getDbPath()}\n`);
  await initDatabase();
  reconcileServerRowsOnStartup();
  startApi();
  startDaemon();   // Start config-watching daemon alongside the API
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

// ─── consentry install ───────────────────────────────────────────────────────
// Install the LaunchAgent plist so Consentry starts automatically at login.

} else if (subcommand === 'install') {
  if (!isMacOS()) {
    console.error('Auto-start via LaunchAgent is only supported on macOS.');
    process.exit(1);
  }
  const result = installLaunchAgent();
  if (result.wasAlreadyInstalled) {
    console.log('Consentry auto-start is already enabled.');
  } else {
    console.log('Consentry auto-start enabled.');
    console.log('');
    console.log('The LaunchAgent will start Consentry automatically on your next login.');
    printLaunchAgentLoadInstructions();
  }

// ─── consentry uninstall ─────────────────────────────────────────────────────
// Remove the LaunchAgent plist so Consentry no longer starts automatically.

} else if (subcommand === 'uninstall') {
  if (!isMacOS()) {
    console.error('Auto-start via LaunchAgent is only supported on macOS.');
    process.exit(1);
  }
  const result = uninstallLaunchAgent();
  if (!result.wasAlreadyInstalled) {
    console.log('Consentry auto-start was not enabled.');
  } else {
    console.log('Consentry auto-start disabled.');
    console.log('Changes will take effect on next login.');
  }

// ─── consentry hook ──────────────────────────────────────────────────────────
// Claude Code PreToolUse hook handler.
// Reads hook JSON from stdin, evaluates policy, writes decision JSON to stdout.
// Designed for remote MCP connectors that can't be wrapped via stdio proxy.

} else if (subcommand === 'hook') {
  const { resolveHookToolIdentifier } = await import('../utils/index.js');
  const { annotateFromToolCall } = await import('../annotations/index.js');
  const { evaluateToolCall } = await import('../policy/index.js');
  const { summarizeToolEvent } = await import('../summarizer/index.js');
  const { classifyToolRisk } = await import('../intent/index.js');
  const { loadConsentryConfig } = await import('../hooks/config.js');
  const { lookupCatalog, lookupConnectorByTool } = await import('../catalog/index.js');
  const { listConfiguredMcpServers } = await import('../config/index.js');
  const crypto = await import('crypto');

  await initDatabase();
  reconcileServerRowsOnStartup();

  const MAX_HOOK_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of process.stdin) {
    totalBytes += (chunk as Buffer).length;
    if (totalBytes > MAX_HOOK_INPUT_BYTES) {
      process.stderr.write(`[consentry] hook input exceeded ${MAX_HOOK_INPUT_BYTES} bytes — rejecting\n`);
      process.exit(1);
    }
    chunks.push(chunk as Buffer);
  }
  const rawInput = Buffer.concat(chunks).toString('utf-8');
  appendHookDebugLog({
    phase: 'raw_stdin',
    raw_input: rawInput,
  });
  const input = JSON.parse(rawInput);

  const { tool_name: rawToolName, tool_input: toolInput, session_id: sessionId } = input;
  const pause = getPauseStatus();
  if (pause.active) {
    appendHookDebugLog({
      phase: 'paused',
      tool_name: rawToolName ?? null,
      session_id: sessionId ?? null,
      paused_until: pause.until.toISOString(),
    });
    process.stderr.write(
      `[consentry] paused for ${formatPauseRemaining(pause.remainingMs)} — allowing ${String(rawToolName)}\n`,
    );
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'allow',
      },
    }));
    process.exit(0);
  }

  const { getDb } = await import('../db/index.js');
  const { hashToolArgs, humanizeServerKey } = await import('../utils/index.js');
  const db = getDb();
  const argsHash = hashToolArgs(toolInput ?? {});
  const clientContext = input?.hook_event_name === 'PreToolUse' || input?.transcript_path
    ? 'claude_code'
    : 'unknown';
  const existingSession = sessionId
    ? db.prepare(
        `SELECT agent_id, agent_name
         FROM sessions
         WHERE id = ?
         LIMIT 1`
      ).get(sessionId) as { agent_id: string | null; agent_name: string | null } | undefined
    : undefined;
  const fallbackAgentName = clientContext === 'claude_code' ? 'claude-code' : clientContext.replace(/_/g, '-');
  const resolvedAgentName = existingSession?.agent_name ?? fallbackAgentName;
  const resolvedAgentId = existingSession?.agent_id ?? crypto
    .createHash('sha256')
    .update(resolvedAgentName)
    .digest('hex')
    .slice(0, 16);

  if (sessionId) {
    db.prepare(`
      INSERT INTO sessions (id, agent_id, agent_name, project_path, start_time)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        agent_id = COALESCE(sessions.agent_id, excluded.agent_id),
        agent_name = COALESCE(sessions.agent_name, excluded.agent_name),
        project_path = COALESCE(sessions.project_path, excluded.project_path)
    `).run(
      sessionId,
      resolvedAgentId,
      resolvedAgentName,
      process.cwd(),
    );
    db.save();
  }

  const resolveNamedServerMatch = (name: string) => {
    const configuredServers = clientContext === 'claude_code'
      ? Object.entries(
          readJsonFile(path.join(os.homedir(), ".claude", ".mcp.json"), {} as { mcpServers?: Record<string, unknown> }).mcpServers ?? {},
        ).map(([configuredName, entry]) => ({
          name: configuredName,
          entry: entry as Parameters<typeof isWrapped>[0],
        }))
      : listConfiguredMcpServers().map((server) => ({
          name: server.name,
          entry: server.entry,
        }));

    const wrappedServers = configuredServers.filter(({ entry }) => isWrapped(entry));
    const normalizedObserved = normalizeNamedServerKey(name);
    const exact = wrappedServers.find(({ name: configuredName }) => normalizeNamedServerKey(configuredName) === normalizedObserved);
    if (exact) return exact;

    const observedCanonical = canonicalNamedServerKeys(name);
    const canonicalMatches = wrappedServers.filter(({ name: configuredName }) => {
      const configuredCanonical = canonicalNamedServerKeys(configuredName);
      for (const key of observedCanonical) {
        if (configuredCanonical.has(key)) return true;
      }
      return false;
    });

    return canonicalMatches.length === 1 ? canonicalMatches[0] : null;
  };

  const parsed = typeof rawToolName === 'string'
    ? resolveHookToolIdentifier(rawToolName, toolInput ?? {})
    : null;
  const namedServerMatch = parsed?.isNamedServer ? resolveNamedServerMatch(parsed.serverKey) : null;
  const observedServerId = !parsed
    ? null
    : namedServerMatch
      ? computeServerId(
          unwrappedCommand(namedServerMatch.entry) ?? namedServerMatch.name,
          unwrappedArgs(namedServerMatch.entry),
        )
      : parsed.serverId;
  const prelimConnector = parsed ? lookupConnectorByTool(parsed.toolName) : null;
  const surfaceKind = !parsed ? null
    : parsed.originKind === 'mcp_remote' ? 'remote_connector'
    : parsed.originKind === 'extension_named' ? 'installed_extension'
    : 'local_server';
  const surfaceLabel = !parsed ? null
    : parsed.originKind === 'mcp_remote'
      ? (prelimConnector?.displayName
          ?? resolveRemoteConnectorDisplayName(parsed.serverKey)
          ?? humanizeServerKey(parsed.serverKey))
      : humanizeServerKey(parsed.serverKey);
  appendHookDebugLog({
    phase: 'parsed',
    tool_name: rawToolName ?? null,
    session_id: sessionId ?? null,
    client_context: clientContext,
    parsed_tool_name: parsed?.toolName ?? null,
    server_key: parsed?.serverKey ?? null,
    origin_kind: parsed?.originKind ?? 'unrecognized',
    surface_kind: surfaceKind,
    surface_label: surfaceLabel,
  });

  db.prepare(`
    INSERT INTO hook_observations
      (id, raw_tool_name, parsed_tool_name, server_key, server_id, origin_kind, client_context, surface_kind, surface_label, session_id, payload_json, observed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    crypto.randomUUID(),
    typeof rawToolName === 'string' ? rawToolName : null,
    parsed?.toolName ?? null,
    parsed?.serverKey ?? null,
    observedServerId,
    parsed?.originKind ?? 'unrecognized',
    clientContext,
    surfaceKind,
    surfaceLabel,
    sessionId ?? null,
    JSON.stringify(input),
  );
  db.save();

  if (!parsed) {
    process.stderr.write(`[consentry] hook observed unrecognized tool identifier: ${String(rawToolName)}\n`);
    process.exit(0);
  }

  const { toolName, serverKey, isNamedServer, originKind } = parsed;
  const serverId = observedServerId;

  const ensureObservedServerRow = (name: string): void => {
    db.prepare(`
      INSERT INTO servers (id, name, source)
      VALUES (?, ?, 'auto-detected')
      ON CONFLICT(id) DO UPDATE SET
        name = COALESCE(servers.name, excluded.name),
        source = COALESCE(servers.source, excluded.source)
    `).run(serverId, name);
  };

  const isNamedServerWrappedForThisHookClient = (name: string): boolean => {
    return resolveNamedServerMatch(name) !== null;
  };

  // Named servers (non-UUID) may or may not be handled by the stdio proxy.
  // Only skip hook enforcement when the current client config actually wraps
  // this named server with `consentry wrap`; historical DB rows are not proof
  // that the active tool call is going through the proxy.
  if (isNamedServer) {
    if (isNamedServerWrappedForThisHookClient(serverKey)) {
      process.exit(0);
    }

    ensureObservedServerRow(humanizeServerKey(serverKey));
  }

  const connector = lookupConnectorByTool(toolName);
  if (connector) {
    ensureObservedServerRow(connector.displayName);
  }

  process.stderr.write(
    `[consentry] hook observed ${originKind}: ${serverKey} → ${toolName}\n`,
  );

  // Classification priority: catalog → cached AI → live AI (else stays unclassified)
  const serverRowForCatalog = db.prepare(`SELECT name, command FROM servers WHERE id = ?`).get(serverId) as
    | { name: string | null; command: string | null }
    | undefined;
  const connectorNameForCatalog =
    connector?.displayName ??
    serverRowForCatalog?.name ??
    surfaceLabel ??
    humanizeServerKey(serverKey);
  const catalogEntry = lookupCatalog(toolName, {
    connectorId: connector?.id ?? null,
    connectorName: connectorNameForCatalog,
    serverName: serverRowForCatalog?.name ?? null,
    surfaceLabel,
  });

  let evaluation: ReturnType<typeof evaluateToolCall> | null = null;

  if (catalogEntry) {
    // Hardcoded catalog hit — skip AI classification entirely
    process.stderr.write(
      `[consentry] catalog: ${toolName} → ${catalogEntry.riskType}/${catalogEntry.riskSubtype}\n`
    );

    if (serverId) annotateFromToolCall(serverId, toolName, toolInput ?? {}, catalogEntry);
  } else {
    // Just-in-time annotation: record the tool and its argument keys as unknown.
    // We no longer seed a verb-prefix guess for remote connectors — an unknown
    // tool stays unknown (policy → consent) until the seed catalog or BYOK AI
    // resolves it. Guessing a risk type from the tool name was unreliable.
    if (serverId) annotateFromToolCall(serverId, toolName, toolInput ?? {});

    // AI risk classification: check if we have a cached classification, if not try AI
    const cachedMeta = db.prepare(
      `SELECT risk_type, risk_subtype, classified_by, description, connector_name, parameters_json, classification_error,
              (julianday('now') - julianday(updated_at)) * 86400000 AS error_age_ms
       FROM tool_metadata WHERE tool_name = ? AND connector_id = ?`
    ).get(toolName, serverId) as { risk_type: string | null; risk_subtype: string | null; classified_by: string | null; description: string | null; connector_name: string | null; parameters_json: string | null; classification_error: string | null; error_age_ms: number | null } | undefined;

    // Resolve a human-readable connector name so the classifier prompt can apply
    // its cloud-service rules (rules 1 & 2 key off the connector name).
    const serverRow = serverRowForCatalog;
    const connectorName = cachedMeta?.connector_name ?? serverRow?.name ?? humanizeServerKey(serverKey);

    // Real server context — a network_target signal the model should see. UUID
    // remote connectors are remote servers; otherwise report the launch command.
    const serverContext =
      originKind === 'mcp_remote'
        ? 'remote server'
        : serverRow?.command
          ? `local process (${serverRow.command})`
          : 'local process';

    const needsAiClassification =
      !cachedMeta?.risk_type ||
      cachedMeta.risk_type === 'unknown' ||
      cachedMeta.classified_by === 'unclassified';

    // After a classification error we keep the tool `unknown` (→ consent) and
    // retry on a later call, but we don't re-hit the API on every single call —
    // a persistently broken model (no credits, not pulled) would otherwise add
    // latency to every tool use. Honour a short persisted cooldown.
    const CLASSIFY_RETRY_COOLDOWN_MS = 60_000;
    const inClassifyCooldown =
      !!cachedMeta?.classification_error &&
      cachedMeta.error_age_ms != null &&
      cachedMeta.error_age_ms < CLASSIFY_RETRY_COOLDOWN_MS;

    if (needsAiClassification && !inClassifyCooldown) {
      const cfg = loadConsentryConfig().intentAnalysis;
      if (cfg?.baseUrl && cfg?.model) {
        const apiConfig = {
          baseUrl: cfg.baseUrl,
          apiKey: cfg.apiKey ?? null,
          model: cfg.model,
          provider: (cfg.provider ?? 'openai-compatible') as 'anthropic' | 'openai-compatible',
          timeoutMs: cfg.timeoutMs ?? 30000,
        };

        let diagnostic: ClassifyDiagnostic | null = null;
        const result = await classifyToolRisk(
          toolName,
          cachedMeta?.description ?? null,
          cachedMeta?.parameters_json ?? null, // full param schema (names + types + descriptions) when captured via tools/list
          apiConfig,
          connectorName,
          serverContext,
          (info) => { diagnostic = info; },
        );

        if (result) {
          // Cache the AI classification. classification_error is reset to NULL —
          // a successful run clears any prior failure note.
          db.prepare(`
            INSERT OR REPLACE INTO tool_metadata
              (tool_name, connector_id, connector_name, description, parameters_json,
               risk_type, risk_subtype, risk_confidence, classified_by, model_used,
               classification_error, created_at, updated_at)
            VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'ai', ?, NULL, datetime('now'), datetime('now'))
          `).run(
            toolName,
            serverId,
            connectorName,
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
        } else {
          // Classification failed (out of credits, model not pulled, timeout,
          // network). The tool stays `unknown` — which routes to consent, not a
          // hard block — and we persist WHY so the user can see it and fix it.
          // The row keeps risk_type unclassified so a later call retries (after
          // the cooldown), and the first clean run overwrites this.
          const errorNote = describeClassifyDiagnostic(diagnostic);
          db.prepare(`
            INSERT INTO tool_metadata
              (tool_name, connector_id, connector_name, description, parameters_json,
               risk_type, risk_subtype, risk_confidence, classified_by, model_used,
               classification_error, created_at, updated_at)
            VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, 'unclassified', ?, ?, datetime('now'), datetime('now'))
            ON CONFLICT(tool_name, connector_id) DO UPDATE SET
              classification_error = excluded.classification_error,
              model_used = excluded.model_used,
              updated_at = datetime('now')
          `).run(
            toolName,
            serverId,
            connectorName,
            cachedMeta?.description ?? null,
            cfg.model,
            errorNote,
          );
          db.save();

          process.stderr.write(
            `[consentry] AI classification failed for ${toolName}: ${errorNote} — leaving unclassified (routes to consent), will retry after cooldown\n`
          );
        }
      }
    }
  }

  // Evaluate policy
  evaluation ??= evaluateToolCall(serverId ?? '', toolName, toolInput ?? {});
  const resolvedEvaluation = evaluation;

  function logHookDecisionEvent(params: {
    decision: string;
    consentId?: string | null;
    policyStatus: 'allowed' | 'blocked' | 'pending';
    ruleTriggered?: string;
  }): { eventId: string; auditSummary: { sentence: string } } {
    const eventId = crypto.randomUUID();
    const auditSummary = summarizeToolEvent({
      name: toolName,
      arguments: toolInput,
      policyStatus: params.policyStatus,
    });

    db.prepare(
      `INSERT INTO decision_events
        (id, session_id, agent_id, agent_name, server_id, surface_kind, surface_label, tool_name, tool_args_hash, tool_args_json, human_summary,
         risk_category, risk_level, policy_rule_triggered, consent_id, decision, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      eventId,
      sessionId ?? null,
      resolvedAgentId,
      resolvedAgentName,
      serverId,
      surfaceKind,
      surfaceLabel,
      toolName,
      argsHash,
      JSON.stringify(toolInput ?? {}),
      auditSummary.sentence,
      resolvedEvaluation.riskCategory,
      resolvedEvaluation.riskLevel,
      params.ruleTriggered ?? resolvedEvaluation.ruleTriggered,
      params.consentId ?? null,
      params.decision,
    );

    for (const rule of resolvedEvaluation.allRules) {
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
    return { eventId, auditSummary };
  }

  // Output explicit allow so Claude Code skips its own permission prompt
  const allowResponse = JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
    },
  });

  if (evaluation.decision === 'allow') {
    logHookDecisionEvent({ decision: 'allowed', policyStatus: 'allowed' });
    process.stdout.write(allowResponse);
    process.exit(0);
  }

  if (evaluation.decision === 'block') {
    const { auditSummary } = logHookDecisionEvent({ decision: 'blocked', policyStatus: 'blocked' });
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
  expireStaleConsentRequests();

  const existing = db.prepare(`
    SELECT id, ${getEffectiveConsentStatusCase()} as status, scope FROM consent_records
    WHERE tool_name = ? AND tool_args_hash = ?
      AND status IN ('pending', 'approved')
      AND (
        status != 'approved'
        OR COALESCE(scope, 'once') != 'session'
        OR session_id = ?
      )
    ORDER BY created_at DESC LIMIT 1
  `).get(toolName, argsHash, sessionId ?? null) as { id: string; status: string; scope: string } | undefined;

  if (existing?.status === 'approved') {
    logHookDecisionEvent({
      decision: existing.scope === 'session' ? 'allowed_session' : 'allowed_once',
      consentId: existing.id,
      policyStatus: 'allowed',
      ruleTriggered: 'consent_approved',
    });
    if (existing.scope === 'once') {
      // Set resolved_by = 'hook' and resolved_at so the proxy can detect this was
      // just consumed by the hook (double-enforcement grace window check).
      db.prepare(
        `UPDATE consent_records SET status = 'expired', resolved_by = 'hook', resolved_at = datetime('now') WHERE id = ?`
      ).run(existing.id);
      db.save();
    }
    process.stdout.write(allowResponse);
    process.exit(0);
  }

  if (existing?.status === 'pending') {
    logHookDecisionEvent({
      decision: 'pending',
      consentId: existing.id,
      policyStatus: 'pending',
    });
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

  // If this tool is unclassified because the AI classifier errored, surface why
  // so the user can tell "couldn't decide" from "genuinely needs review".
  const classifyErrorRow = db.prepare(
    `SELECT classification_error FROM tool_metadata WHERE tool_name = ? AND connector_id = ?`
  ).get(toolName, serverId) as { classification_error: string | null } | undefined;
  const classifyErrorNote =
    evaluation.riskCategory === 'unknown' && classifyErrorRow?.classification_error
      ? ` Consentry could not automatically classify this tool (${classifyErrorRow.classification_error}), so it needs your decision.`
      : '';

  const consentId = crypto.randomUUID();
  const { eventId, auditSummary } = logHookDecisionEvent({
    decision: 'pending',
    consentId,
    policyStatus: 'pending',
  });

  db.prepare(`
    INSERT INTO consent_records
      (id, decision_event_id, session_id, server_id, surface_kind, surface_label, tool_name, tool_args_hash, execution_summary, human_summary,
       risk_category, risk_level, risk_subtype, subtype_confidence, status, agent_name, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, datetime('now'), ${computePendingConsentExpiresAtSql()})
  `).run(
    consentId,
    eventId,
    sessionId ?? null,
    serverId,
    surfaceKind,
    surfaceLabel,
    toolName,
    argsHash,
    JSON.stringify(toolInput ?? {}),
    auditSummary.sentence,
    evaluation.riskCategory,
    evaluation.riskLevel,
    subtypeRow?.risk_subtype ?? null,
    subtypeRow?.subtype_confidence ?? null,
    resolvedAgentName,
    String(process.env.CONSENTRY_PENDING_CONSENT_TTL_HOURS ?? 5),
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
      permissionDecisionReason: `Consentry: this action requires human approval.${classifyErrorNote} Tell the user that Consentry flagged this action and is waiting for their approval. They can run \`consentry pending\` in their terminal to review and approve it.`,
    },
  }));
  process.exit(0);

// ─── unknown ──────────────────────────────────────────────────────────────────

} else {
  console.error(`Unknown command: ${subcommand}`);
  console.error('');
  console.error('Usage:');
  console.error('  consentry init                              Wrap all existing MCP servers');
  console.error('  consentry validate [--json]                 Inspect detected client configs and MCP wiring');
  console.error('  consentry list [-v|--verbose] [--tools <name>]  List configured servers');
  console.error('  consentry serve                             Start the dashboard API on :9100 (no proxy)');
  console.error('  consentry repair                            Reconcile configured server IDs in the DB');
  console.error('  consentry pause [duration]                  Bypass policy checks temporarily (default 6h)');
  console.error('  consentry resume                            End a temporary pause');
  console.error('  consentry status                            Show whether Consentry is paused');
  console.error('  consentry daemon                            Watch config, auto-wrap new servers');
  console.error('  consentry install                           Enable auto-start at login (macOS)');
  console.error('  consentry uninstall                         Disable auto-start at login (macOS)');
  console.error('  consentry wrap -- <command> [args...]       Start proxy for one server');
  console.error('  consentry hook                              Claude Code PreToolUse hook handler');
  console.error('  consentry pending                           List pending consent requests');
  console.error('  consentry activity [--since 24h] [--agent X] [--server X] [--resolution allow|block|pending] [--json]');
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
