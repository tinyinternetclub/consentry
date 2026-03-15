/**
 * DB migration unit tests — run with: npm run test:db
 *
 * Tests that initDb() produces the correct schema on a fresh DB,
 * and correctly migrates an old DB that still has extracted_target.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TSX  = join(ROOT, 'node_modules', '.bin', 'tsx');

// Returns column names for a table
function cols(db: Database.Database, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>)
    .map((r) => r.name);
}

// Runs initDb() in a subprocess with the given DB path
function runInitDb(dbPath: string): void {
  const result = spawnSync(TSX, [join(ROOT, 'test-fixtures', 'run-initdb.ts')], {
    env: { ...process.env, CONSENTRY_DB_PATH: dbPath },
    encoding: 'utf8',
    timeout: 15_000,
    cwd: ROOT,
  });
  if (result.status !== 0) {
    throw new Error(`initDb subprocess failed:\n${result.stderr}\n${result.stdout}`);
  }
}

// ─── Test 1: fresh DB ────────────────────────────────────────────────────────

test('fresh DB: decision_events has tool_args_json, servers has registry_identifier + source', () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'consentry-test-'));
  const dbPath = join(tmpDir, 'consentry.db');
  try {
    runInitDb(dbPath);

    const db = new Database(dbPath);

    const decisionCols = cols(db, 'decision_events');
    console.log('  decision_events columns:', decisionCols.join(', '));
    assert.ok(decisionCols.includes('tool_args_json'),    'decision_events.tool_args_json should exist');
    assert.ok(!decisionCols.includes('extracted_target'), 'decision_events.extracted_target should NOT exist');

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

test('old DB: extracted_target is renamed to tool_args_json, registry_identifier + source are added', () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'consentry-test-'));
  const dbPath = join(tmpDir, 'consentry.db');
  try {
    // Build old-schema DB directly (pre-migration state)
    const db = new Database(dbPath);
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
    db.close();

    // Run initDb — should apply all migrations
    runInitDb(dbPath);

    const db2 = new Database(dbPath);

    const decisionCols = cols(db2, 'decision_events');
    console.log('  decision_events columns (post-migration):', decisionCols.join(', '));
    assert.ok(decisionCols.includes('tool_args_json'),    'extracted_target should be renamed to tool_args_json');
    assert.ok(!decisionCols.includes('extracted_target'), 'old column extracted_target should be gone');
    assert.ok(decisionCols.includes('human_summary'),     'human_summary migration should have run');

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
