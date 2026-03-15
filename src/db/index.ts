import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

// All Consentry instances (one per wrapped MCP server) share this single database.
// WAL mode is what makes that safe — concurrent reads from the dashboard or CLI
// won't block writes from the proxy, and vice versa.
// CONSENTRY_DB_PATH can be set to redirect to a different file (e.g. during tests).
const DB_PATH = process.env.CONSENTRY_DB_PATH ?? path.join(os.homedir(), '.consentry', 'consentry.db');
const DB_DIR = path.dirname(DB_PATH);

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS sessions (
    id                TEXT PRIMARY KEY,
    agent_id          TEXT,
    agent_name        TEXT,
    task_description  TEXT,
    trigger_source    TEXT,     -- manual | scheduled | autonomous
    project_path      TEXT,
    policy_id         TEXT,
    start_time        DATETIME,
    end_time          DATETIME
  );

  CREATE TABLE IF NOT EXISTS policies (
    id          TEXT PRIMARY KEY,
    preset      TEXT,
    policy_json TEXT,
    created_at  DATETIME
  );

  CREATE TABLE IF NOT EXISTS servers (
    id                  TEXT PRIMARY KEY,
    name                TEXT,
    command             TEXT,     -- spawn command for stdio server
    args                TEXT,     -- JSON array of arguments
    tls_enabled         BOOLEAN,
    fingerprint         TEXT,
    tool_list_hash      TEXT,     -- hash of tools/list response for change detection
    last_scanned        DATETIME,
    allow_full_context  BOOLEAN,
    registry_identifier TEXT,     -- identifier in the MCP server registry (Step 10)
    source              TEXT      -- how the server was added: manual | registry | auto-detected
  );

  CREATE TABLE IF NOT EXISTS tool_annotations (
    id            TEXT PRIMARY KEY,
    server_id     TEXT,
    tool_name     TEXT,
    argument_name TEXT,
    risk_type     TEXT,     -- filesystem_path | network_target | shell_command | persistence_schedule | unknown
    confidence    TEXT,     -- high | medium | low | none
    source        TEXT,     -- heuristic | manual
    created_at    DATETIME,
    updated_at    DATETIME
  );

  CREATE TABLE IF NOT EXISTS decision_events (
    id                   TEXT PRIMARY KEY,
    session_id           TEXT,
    agent_id             TEXT,
    server_id            TEXT,
    tool_name            TEXT,
    tool_args_json       TEXT,
    human_summary        TEXT,     -- plain-English sentence from toolSummarizer
    risk_category        TEXT,     -- filesystem | network | publish | persistence | server
    risk_level           TEXT,     -- low | medium | high
    policy_rule_triggered TEXT,
    consent_id           TEXT,
    decision             TEXT,     -- allowed | blocked | allowed_once | allowed_session
    timestamp            DATETIME
  );

  CREATE INDEX IF NOT EXISTS tool_annotations_lookup
    ON tool_annotations(server_id, tool_name);

  CREATE TABLE IF NOT EXISTS consent_records (
    id                TEXT PRIMARY KEY,
    session_id        TEXT,
    tool_name         TEXT,
    tool_args_hash    TEXT,     -- hash of arguments for matching retries
    execution_summary TEXT,     -- JSON: raw tool arguments
    human_summary     TEXT,     -- plain-English sentence from toolSummarizer
    risk_category     TEXT,
    risk_level        TEXT,
    status            TEXT,     -- pending | approved | denied | expired
    scope             TEXT,     -- once | session
    resolved_by       TEXT,     -- dashboard | cli | slack | telegram
    created_at        DATETIME,
    resolved_at       DATETIME
  );
`;

export function initDb(): Database.Database {
  fs.mkdirSync(DB_DIR, { recursive: true });

  const db = new Database(DB_PATH);

  // WAL (Write-Ahead Logging) allows the dashboard to read while the proxy writes,
  // without either blocking the other.
  db.pragma('journal_mode = WAL');

  // If the database is locked by another Consentry instance, wait up to 5s
  // before throwing. Without this, concurrent writes fail immediately.
  db.pragma('busy_timeout = 5000');

  db.exec(SCHEMA);

  // Migrations: add columns that may not exist in databases created before this version.
  // SQLite does not support IF NOT EXISTS on ALTER TABLE, so we catch and ignore the error.
  const migrations = [
    `ALTER TABLE consent_records  ADD COLUMN human_summary TEXT`,
    `ALTER TABLE decision_events  ADD COLUMN human_summary TEXT`,
    `ALTER TABLE decision_events  RENAME COLUMN extracted_target TO tool_args_json`,
    `ALTER TABLE servers           ADD COLUMN registry_identifier TEXT`,
    `ALTER TABLE servers           ADD COLUMN source TEXT`,
  ];
  for (const sql of migrations) {
    try { db.exec(sql); } catch { /* column already exists — safe to ignore */ }
  }

  return db;
}

// Singleton — all modules call getDb() rather than initializing their own connection.
// One Consentry instance = one DB connection.
let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) _db = initDb();
  return _db;
}

export { DB_PATH };
