/**
 * Hook handler integration tests — run with: npm run test:hook
 *
 * Tests the `consentry hook` PreToolUse handler end-to-end by spawning
 * it as a subprocess with controlled stdin and a temp DB per test.
 *
 * No mocking: each test exercises the full classification → policy →
 * consent record path. The hook subprocess is kept to the catalog path
 * so no Ollama/AI calls are made.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import initSqlJs from 'sql.js';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TSX  = join(ROOT, 'node_modules', '.bin', 'tsx');
const CLI  = join(ROOT, 'src', 'cli', 'index.ts');

// A valid UUID used as the remote connector ID in all tests.
const TEST_UUID = '12345678-1234-1234-1234-123456789abc';

// Build a full MCP tool identifier as Claude Code sends it.
function toolId(toolName: string): string {
  return `mcp__${TEST_UUID}__${toolName}`;
}

// Build the hook JSON payload that Claude Code writes to stdin.
function hookPayload(rawToolName: string, toolInput: Record<string, unknown> = {}): string {
  return JSON.stringify({
    tool_name:  rawToolName,
    tool_input: toolInput,
    session_id: 'test-session-hook',
  });
}

// Run `consentry hook` as a subprocess with given stdin and DB path.
function runHook(dbPath: string, stdin: string) {
  return spawnSync(TSX, [CLI, 'hook'], {
    input:    stdin,
    env:      { ...process.env, CONSENTRY_DB_PATH: dbPath },
    encoding: 'utf8',
    timeout:  20_000,
    cwd:      ROOT,
  });
}

// Initialize a fresh DB at dbPath using the existing fixture script.
function runInitDb(dbPath: string): void {
  const result = spawnSync(TSX, [join(ROOT, 'tests', 'fixtures', 'run-initdb.ts')], {
    env:      { ...process.env, CONSENTRY_DB_PATH: dbPath },
    encoding: 'utf8',
    timeout:  15_000,
    cwd:      ROOT,
  });
  if (result.status !== 0) {
    throw new Error(`initDatabase failed:\n${result.stderr}\n${result.stdout}`);
  }
}

// Open a sql.js database from a file for assertions and in-test mutations.
async function openDb(dbPath: string) {
  const SQL = await initSqlJs();
  return new SQL.Database(readFileSync(dbPath));
}

// Save an in-memory sql.js database back to disk.
async function saveDb(db: Awaited<ReturnType<typeof openDb>>, dbPath: string) {
  writeFileSync(dbPath, Buffer.from(db.export()));
}

// Parse the hookSpecificOutput from the hook's stdout.
function hookOutput(stdout: string): { permissionDecision: string; permissionDecisionReason?: string } | null {
  if (!stdout.trim()) return null;
  const parsed = JSON.parse(stdout.trim());
  return parsed.hookSpecificOutput ?? null;
}

// Create an isolated temp DB and return its path.
function makeTmpDb(): string {
  const dir    = mkdtempSync(join(tmpdir(), 'consentry-hook-test-'));
  const dbPath = join(dir, 'consentry.db');
  runInitDb(dbPath);
  return dbPath;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────────────────────

test('non-MCP tool passes through without output', () => {
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload('Bash', { command: 'ls' }));

  assert.strictEqual(result.status, 0, `expected exit 0, got ${result.status}\nstderr: ${result.stderr}`);
  assert.strictEqual(result.stdout.trim(), '', 'expected empty stdout for non-MCP tools');
});

test('named local MCP server passes through without output', async () => {
  // mcp__filesystem__read_file — named server, proxied via stdio proxy.
  // The hook skips it because "filesystem" is in the servers table.
  const dbPath = makeTmpDb();

  // Register "filesystem" as a proxied server so the hook recognises it.
  const db = await openDb(dbPath);
  db.run(`INSERT OR IGNORE INTO servers (id, name, command, args, source)
          VALUES ('aabbccddaabbccdd', 'filesystem', 'npx', '[]', 'manual')`);
  await saveDb(db, dbPath);
  db.close();

  const result = runHook(dbPath, hookPayload('mcp__filesystem__read_file', { path: '/tmp/test.txt' }));

  assert.strictEqual(result.status, 0, `expected exit 0\nstderr: ${result.stderr}`);
  assert.strictEqual(result.stdout.trim(), '', 'expected empty stdout for proxied named server');
});

test('unproxied named server (Desktop Commander) is evaluated by the hook', () => {
  // mcp__Desktop_Commander__start_process — named server, NOT in the servers
  // table (DC runs as a Claude Code extension, not via consentry wrap).
  // The hook must evaluate it rather than pass it through.
  // start_process is shell_command/execute — blocked by default policy.
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload('mcp__Desktop_Commander__start_process', { command: 'echo hello' }));
  const out    = hookOutput(result.stdout);

  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  assert.ok(out !== null, 'expected hookSpecificOutput (tool was evaluated, not passed through)');
  assert.strictEqual(out!.permissionDecision, 'deny', 'expected deny — shell disabled by default policy');
});

test('catalog riskType "none" auto-allows without policy evaluation', () => {
  // gmail_get_profile is "none" — sandboxed read, no local access
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload(toolId('gmail_get_profile')));

  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'allow');
});

test('catalog network_target is blocked by default policy', () => {
  // gmail_create_draft → network_target; default policy has network.enabled: false
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload(toolId('gmail_create_draft'), { to: 'test@example.com', subject: 'Hello' }));

  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'deny');
  assert.ok(out!.permissionDecisionReason?.includes('policy'), `reason should mention policy: ${out!.permissionDecisionReason}`);
});

test('catalog filesystem_path with no consent creates pending record and denies', async () => {
  // read_file → filesystem_path; no existing consent → require_consent → deny
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload(toolId('read_file'), { path: '/tmp/hooktest.txt' }));

  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'deny');

  // Verify a pending consent record was created in the DB
  const db = await openDb(dbPath);
  const rows = db.exec(`SELECT status FROM consent_records WHERE tool_name = 'read_file'`);
  assert.ok(rows.length > 0 && rows[0].values.length > 0, 'expected a consent_record row');
  assert.strictEqual(rows[0].values[0][0], 'pending');
  db.close();
});

test('second call with pending consent returns "waiting for approval"', () => {
  const dbPath  = makeTmpDb();
  const payload = hookPayload(toolId('read_file'), { path: '/tmp/hooktest.txt' });

  // First call creates the pending record
  runHook(dbPath, payload);

  // Second call should see the pending record and tell the agent to wait
  const result = runHook(dbPath, payload);
  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'deny');
  assert.ok(
    out!.permissionDecisionReason?.includes('waiting for'),
    `reason should say "waiting for": ${out!.permissionDecisionReason}`,
  );
});

test('approved consent allows the call', async () => {
  const dbPath  = makeTmpDb();
  const payload = hookPayload(toolId('read_file'), { path: '/tmp/hooktest.txt' });

  // First call creates the pending record
  runHook(dbPath, payload);

  // Approve it via direct DB mutation (simulates dashboard/CLI approval)
  const db = await openDb(dbPath);
  db.run(`UPDATE consent_records SET status = 'approved', scope = 'session' WHERE status = 'pending'`);
  await saveDb(db, dbPath);
  db.close();

  // Second call should see the approved record and allow
  const result = runHook(dbPath, payload);
  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'allow');
});

test('"once" scoped approved consent expires after use', async () => {
  const dbPath  = makeTmpDb();
  const payload = hookPayload(toolId('read_file'), { path: '/tmp/hooktest.txt' });

  runHook(dbPath, payload);

  // Approve with scope "once"
  const db = await openDb(dbPath);
  db.run(`UPDATE consent_records SET status = 'approved', scope = 'once' WHERE status = 'pending'`);
  await saveDb(db, dbPath);
  db.close();

  // First use: allowed and record expired
  const first = runHook(dbPath, payload);
  assert.strictEqual(hookOutput(first.stdout)?.permissionDecision, 'allow', `stderr: ${first.stderr}`);

  // Verify record is now expired
  const db2   = await openDb(dbPath);
  const rows  = db2.exec(`SELECT status FROM consent_records WHERE tool_name = 'read_file'`);
  const statuses = rows[0]?.values.map((r: unknown[]) => r[0]) ?? [];
  assert.ok(statuses.includes('expired'), `expected expired record, got: ${statuses}`);
  db2.close();

  // Second use: pending again (expired record not reused)
  const second = runHook(dbPath, payload);
  assert.strictEqual(hookOutput(second.stdout)?.permissionDecision, 'deny');
});

test('decision_event is written to audit log', async () => {
  // Use gmail_create_draft (network_target) — goes through full policy path and logs an event.
  // riskType "none" tools (e.g. gmail_get_profile) skip policy and don't write a decision_event.
  const dbPath = makeTmpDb();
  runHook(dbPath, hookPayload(toolId('gmail_create_draft'), { to: 'test@example.com' }));

  const db   = await openDb(dbPath);
  const rows = db.exec(`SELECT tool_name, decision FROM decision_events WHERE tool_name = 'gmail_create_draft'`);
  assert.ok(rows.length > 0 && rows[0].values.length > 0, 'expected a decision_events row');
  assert.strictEqual(rows[0].values[0][0], 'gmail_create_draft');
  assert.strictEqual(rows[0].values[0][1], 'blocked');
  db.close();
});

test('decision_event_rules rows written for multi-rule evaluation', async () => {
  // read_file triggers filesystem evaluation → at least one rule row
  const dbPath = makeTmpDb();
  runHook(dbPath, hookPayload(toolId('read_file'), { path: '/tmp/hooktest.txt' }));

  const db = await openDb(dbPath);
  const eventRows = db.exec(`SELECT id FROM decision_events WHERE tool_name = 'read_file'`);
  assert.ok(eventRows.length > 0 && eventRows[0].values.length > 0, 'expected decision_event row');
  const eventId = eventRows[0].values[0][0] as string;

  const ruleRows = db.exec(`SELECT COUNT(*) FROM decision_event_rules WHERE decision_event_id = '${eventId}'`);
  const count = ruleRows[0].values[0][0] as number;
  assert.ok(count >= 1, `expected at least 1 rule row, got ${count}`);
  db.close();
});

test('uncataloged tool: heuristic classification runs and policy applies', () => {
  // send_webhook is not in the catalog — falls through to heuristic annotation.
  // The "url" argument key is classified as network_target by the heuristic.
  // Default policy blocks network → deny.
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload(toolId('send_webhook'), { url: 'https://example.com' }));

  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'deny');
});

test('restricted path is hard-blocked', () => {
  // ~/.ssh/id_rsa is in the default restricted_paths list → block (not require_consent)
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload(toolId('read_file'), { path: '~/.ssh/id_rsa' }));

  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'deny');
  assert.ok(
    out!.permissionDecisionReason?.includes('restricted'),
    `reason should mention "restricted": ${out!.permissionDecisionReason}`,
  );
});

test('hidden file is hard-blocked', () => {
  // Files with a dot-prefixed basename are blocked when block_hidden is true (default)
  const dbPath = makeTmpDb();
  const result = runHook(dbPath, hookPayload(toolId('read_file'), { path: '/tmp/.hidden_config' }));

  assert.strictEqual(result.status, 0, `stderr: ${result.stderr}`);
  const out = hookOutput(result.stdout);
  assert.ok(out, 'expected hook output');
  assert.strictEqual(out!.permissionDecision, 'deny');
  assert.ok(
    out!.permissionDecisionReason?.includes('Hidden'),
    `reason should mention "Hidden": ${out!.permissionDecisionReason}`,
  );
});

test('riskType "none" tool does not write a decision_event', async () => {
  // Sandboxed tools (riskType "none") exit before policy evaluation and audit logging.
  // This is intentional — they produce no audit noise.
  const dbPath = makeTmpDb();
  runHook(dbPath, hookPayload(toolId('gmail_get_profile')));

  const db    = await openDb(dbPath);
  const rows  = db.exec(`SELECT COUNT(*) FROM decision_events WHERE tool_name = 'gmail_get_profile'`);
  const count = rows[0]?.values[0][0] as number ?? 0;
  assert.strictEqual(count, 0, `expected 0 decision_events for riskType "none" tool, got ${count}`);
  db.close();
});
