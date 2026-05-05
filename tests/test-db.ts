/**
 * DB migration unit tests — run with: npm run test:db
 *
 * Tests that initDatabase() produces the correct schema on a fresh DB,
 * correctly migrates an old DB, and creates the decision_event_rules table.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import initSqlJs from 'sql.js';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NODE = process.execPath;

// Opens a sql.js database from a file path
async function openDb(dbPath: string) {
  const SQL = await initSqlJs();
  const buffer = readFileSync(dbPath);
  return new SQL.Database(buffer);
}

// Returns column names for a table
function cols(db: ReturnType<Awaited<ReturnType<typeof initSqlJs>>['Database']['prototype']['constructor']>, table: string): string[] {
  const stmt = db.prepare(`PRAGMA table_info(${table})`);
  const names: string[] = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    names.push(row.name as string);
  }
  stmt.free();
  return names;
}

// Returns table names in the DB
function tables(db: any): string[] {
  const stmt = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`);
  const names: string[] = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    names.push(row.name as string);
  }
  stmt.free();
  return names;
}

// Runs initDatabase() in a subprocess with the given DB path
function runInitDb(dbPath: string): void {
  const result = spawnSync(NODE, ['--import', 'tsx', join(ROOT, 'tests', 'fixtures', 'run-initdb.ts')], {
    env: { ...process.env, CONSENTRY_DB_PATH: dbPath },
    encoding: 'utf8',
    timeout: 30_000,
    cwd: ROOT,
  });
  if (result.status !== 0) {
    throw new Error(`initDatabase subprocess failed:\n${result.stderr}\n${result.stdout}`);
  }
}

function runReconcile(dbPath: string, homeDir: string): void {
  const result = spawnSync(NODE, ['--import', 'tsx', join(ROOT, 'tests', 'fixtures', 'run-reconcile.ts')], {
    env: {
      ...process.env,
      HOME: homeDir,
      CONSENTRY_DB_PATH: dbPath,
    },
    encoding: 'utf8',
    timeout: 30_000,
    cwd: ROOT,
  });
  if (result.status !== 0) {
    throw new Error(`reconcile subprocess failed:\n${result.stderr}\n${result.stdout}`);
  }
}

function serverId(command: string, args: string[] = []): string {
  const key = args.length ? `${command} ${args.join(' ')}` : command;
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

// ─── Test 1: fresh DB ────────────────────────────────────────────────────────

test('fresh DB: all tables and columns exist', async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'consentry-test-'));
  const dbPath = join(tmpDir, 'consentry.db');
  try {
    runInitDb(dbPath);
    const db = await openDb(dbPath);

    // Verify all expected tables exist
    const tableNames = tables(db);
    console.log('  tables:', tableNames.join(', '));
    for (const expected of ['sessions', 'policies', 'servers', 'tool_annotations',
                            'decision_events', 'decision_event_rules', 'consent_records']) {
      assert.ok(tableNames.includes(expected), `table '${expected}' should exist`);
    }

    const decisionCols = cols(db, 'decision_events');
    console.log('  decision_events columns:', decisionCols.join(', '));
    assert.ok(decisionCols.includes('tool_args_json'),    'decision_events.tool_args_json should exist');
    assert.ok(decisionCols.includes('human_summary'),     'decision_events.human_summary should exist');
    assert.ok(!decisionCols.includes('extracted_target'), 'decision_events.extracted_target should NOT exist');

    const rulesCols = cols(db, 'decision_event_rules');
    console.log('  decision_event_rules columns:', rulesCols.join(', '));
    assert.ok(rulesCols.includes('id'),                'decision_event_rules.id should exist');
    assert.ok(rulesCols.includes('decision_event_id'), 'decision_event_rules.decision_event_id should exist');
    assert.ok(rulesCols.includes('rule_triggered'),    'decision_event_rules.rule_triggered should exist');
    assert.ok(rulesCols.includes('risk_category'),     'decision_event_rules.risk_category should exist');
    assert.ok(rulesCols.includes('risk_level'),        'decision_event_rules.risk_level should exist');
    assert.ok(rulesCols.includes('reason'),            'decision_event_rules.reason should exist');

    const serverCols = cols(db, 'servers');
    console.log('  servers columns:', serverCols.join(', '));
    assert.ok(serverCols.includes('registry_identifier'), 'servers.registry_identifier should exist');
    assert.ok(serverCols.includes('source'),              'servers.source should exist');

    const sessionCols = cols(db, 'sessions');
    console.log('  sessions columns:', sessionCols.join(', '));
    assert.ok(sessionCols.includes('agent_id'),   'sessions.agent_id should exist');
    assert.ok(sessionCols.includes('agent_name'), 'sessions.agent_name should exist');
    assert.ok(sessionCols.includes('end_time'),   'sessions.end_time should exist');

    const consentCols = cols(db, 'consent_records');
    console.log('  consent_records columns:', consentCols.join(', '));
    assert.ok(consentCols.includes('session_id'),    'consent_records.session_id should exist');
    assert.ok(consentCols.includes('human_summary'), 'consent_records.human_summary should exist');

    db.close();
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ─── Test 2: old DB with extracted_target gets migrated ──────────────────────

test('old DB: extracted_target is renamed to tool_args_json, new columns added', async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'consentry-test-'));
  const dbPath = join(tmpDir, 'consentry.db');
  try {
    // Build old-schema DB directly (pre-migration state)
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.exec(`
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, agent_id TEXT, agent_name TEXT,
        task_description TEXT, trigger_source TEXT,
        project_path TEXT, policy_id TEXT,
        start_time DATETIME, end_time DATETIME
      );
      CREATE TABLE policies (
        id TEXT PRIMARY KEY, preset TEXT, policy_json TEXT, created_at DATETIME
      );
      CREATE TABLE servers (
        id TEXT PRIMARY KEY, name TEXT, command TEXT, args TEXT,
        tls_enabled BOOLEAN, fingerprint TEXT, tool_list_hash TEXT,
        last_scanned DATETIME, allow_full_context BOOLEAN
      );
      CREATE TABLE tool_annotations (
        id TEXT PRIMARY KEY, server_id TEXT, tool_name TEXT,
        argument_name TEXT, risk_type TEXT, confidence TEXT, source TEXT,
        created_at DATETIME, updated_at DATETIME
      );
      CREATE TABLE decision_events (
        id TEXT PRIMARY KEY, session_id TEXT, agent_id TEXT, server_id TEXT,
        tool_name TEXT, extracted_target TEXT,
        risk_category TEXT, risk_level TEXT, policy_rule_triggered TEXT,
        consent_id TEXT, decision TEXT, timestamp DATETIME
      );
      CREATE TABLE consent_records (
        id TEXT PRIMARY KEY, session_id TEXT, tool_name TEXT,
        tool_args_hash TEXT, execution_summary TEXT,
        risk_category TEXT, risk_level TEXT, status TEXT,
        scope TEXT, resolved_by TEXT, created_at DATETIME, resolved_at DATETIME
      );
    `);
    writeFileSync(dbPath, Buffer.from(db.export()));
    db.close();

    // Run initDatabase — should apply all migrations
    runInitDb(dbPath);

    const db2 = await openDb(dbPath);

    const decisionCols = cols(db2, 'decision_events');
    console.log('  decision_events columns (post-migration):', decisionCols.join(', '));
    assert.ok(decisionCols.includes('tool_args_json'),    'extracted_target should be renamed to tool_args_json');
    assert.ok(!decisionCols.includes('extracted_target'), 'old column extracted_target should be gone');
    assert.ok(decisionCols.includes('human_summary'),     'human_summary migration should have run');

    // decision_event_rules should be created even on migrated DBs
    const tableNames = tables(db2);
    assert.ok(tableNames.includes('decision_event_rules'), 'decision_event_rules table should be created on migration');

    const serverCols = cols(db2, 'servers');
    console.log('  servers columns (post-migration):', serverCols.join(', '));
    assert.ok(serverCols.includes('registry_identifier'), 'registry_identifier should be added');
    assert.ok(serverCols.includes('source'),              'source should be added');

    const consentCols = cols(db2, 'consent_records');
    console.log('  consent_records columns (post-migration):', consentCols.join(', '));
    assert.ok(consentCols.includes('human_summary'), 'human_summary should be added to consent_records');

    db2.close();
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('reconcileConfiguredServerRows migrates legacy server IDs and backfills null consent server_id', async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'consentry-test-'));
  const dbPath = join(tmpDir, 'consentry.db');
  const homeDir = join(tmpDir, 'home');
  const claudeConfigPath = join(homeDir, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');

  try {
    runInitDb(dbPath);

    mkdirSync(dirname(claudeConfigPath), { recursive: true });
    writeFileSync(
      claudeConfigPath,
      JSON.stringify({
        mcpServers: {
          'obsidian-vault': {
            command: 'consentry',
            args: ['wrap', '--', 'node', '/tmp/obsidian/index.js'],
          },
        },
      }, null, 2),
    );

    const SQL = await initSqlJs();
    const db = new SQL.Database(readFileSync(dbPath));
    db.run(`
      INSERT INTO servers (id, name, command, args, source)
      VALUES ('legacy-server-row', 'obsidian-vault', '/old/bin/obsidian-mcp', '[]', 'auto-detected');

      INSERT INTO decision_events (
        id, session_id, server_id, tool_name, tool_args_json, human_summary,
        risk_category, risk_level, policy_rule_triggered, decision, timestamp
      ) VALUES (
        'event-1', 'session-1', '${serverId('node')}', 'list_notes', '{}', 'summary',
        'filesystem', 'medium', 'policy', 'require_consent', '2026-05-05 17:38:15'
      );

      INSERT INTO consent_records (
        id, session_id, server_id, tool_name, tool_args_hash, execution_summary,
        human_summary, risk_category, risk_level, status, created_at
      ) VALUES (
        'consent-1', 'session-1', NULL, 'list_notes', 'hash-1', '{}',
        'summary', 'filesystem', 'medium', 'pending', '2026-05-05 17:38:15'
      );
    `);
    writeFileSync(dbPath, Buffer.from(db.export()));
    db.close();

    runReconcile(dbPath, homeDir);

    const db2 = await openDb(dbPath);
    const expectedId = serverId('node', ['/tmp/obsidian/index.js']);

    const serverRows = db2.exec(`SELECT id, name, command, args FROM servers WHERE name = 'obsidian-vault'`);
    assert.strictEqual(serverRows[0]?.values.length, 1, 'expected exactly one obsidian-vault server row');
    assert.deepStrictEqual(serverRows[0]?.values[0], [
      expectedId,
      'obsidian-vault',
      'node',
      '["/tmp/obsidian/index.js"]',
    ]);

    const eventRows = db2.exec(`SELECT server_id FROM decision_events WHERE id = 'event-1'`);
    assert.strictEqual(eventRows[0]?.values[0]?.[0], expectedId, 'decision_events.server_id should be migrated');

    const consentRows = db2.exec(`SELECT server_id FROM consent_records WHERE id = 'consent-1'`);
    assert.strictEqual(consentRows[0]?.values[0]?.[0], expectedId, 'consent_records.server_id should be backfilled');

    const legacyRows = db2.exec(`SELECT id FROM servers WHERE id = 'legacy-server-row'`);
    assert.strictEqual(legacyRows[0]?.values.length ?? 0, 0, 'legacy server row should be removed');

    db2.close();
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
