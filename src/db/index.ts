import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';
import fs from 'fs';
import os from 'os';
import path from 'path';
import util from 'util';
import { hashToolArgs } from '../utils/index.js';

// All Consentry instances (one per wrapped MCP server) share this single database file.
// sql.js runs SQLite in WASM — no native modules, works on any Node version.
// Each process keeps an in-memory copy and saves to disk after writes.
// The user's real, production database. Tests and scripts must NEVER open this.
const PRODUCTION_DB_PATH = path.join(os.homedir(), '.consentry', 'consentry.db');
const DEFAULT_DB_BACKUP_INTERVAL_HOURS = 12;

// True when this process is a test runner. node:test sets NODE_TEST_CONTEXT in
// every test worker; npm sets npm_lifecycle_event to the script name; `node
// --test` shows up in exec/argv. Any one is sufficient.
function isTestContext(): boolean {
  if (process.env.NODE_TEST_CONTEXT) return true;
  const lifecycle = process.env.npm_lifecycle_event ?? '';
  if (lifecycle === 'test' || lifecycle.startsWith('test:')) return true;
  if (process.execArgv.some((arg) => arg === '--test' || arg.startsWith('--test='))) return true;
  if (process.argv.some((arg) => arg === '--test')) return true;
  return false;
}

// HARD SAFETY GUARD. Refuse, unconditionally, to resolve the real production
// database from a test context. This makes it physically impossible for a test
// (or a script run under `npm test`) to open, read, write, or DELETE the user's
// real ~/.consentry/consentry.db — no matter the import order, no matter whether
// someone forgot to set CONSENTRY_DB_PATH. A test that hits this MUST point
// CONSENTRY_DB_PATH at a temp file. There is no opt-out. This guard exists
// because a test silently wiped the real DB (2026-06-08); it must never recur.
function assertNotProductionDbInTest(resolvedPath: string): void {
  if (isTestContext() && path.resolve(resolvedPath) === path.resolve(PRODUCTION_DB_PATH)) {
    throw new Error(
      `[consentry] SAFETY GUARD: refusing to open the real database at ${PRODUCTION_DB_PATH} ` +
      `from a test context. Set CONSENTRY_DB_PATH to a temporary file BEFORE importing the db module. ` +
      `This guard prevents tests from ever wiping real data.`,
    );
  }
}

// CONSENTRY_DB_PATH can be set to redirect to a different file (e.g. during tests).
//
// IMPORTANT: resolve the path LAZILY (read the env var on every call), never
// cache it in a module-level const. A cached const is captured at import time —
// if any module statically imports something that transitively loads this file
// before a test sets CONSENTRY_DB_PATH, the const binds to the real
// ~/.consentry/consentry.db and every subsequent read/write/DELETE hits the
// user's real database. That has wiped real data. Resolving at call-time makes
// import order irrelevant. Every resolution is also run through the hard test
// guard above, so a test can never reach the production file.
function currentDbPath(): string {
  const resolved = process.env.CONSENTRY_DB_PATH ?? PRODUCTION_DB_PATH;
  assertNotProductionDbInTest(resolved);
  return resolved;
}
function currentDbDir(): string {
  return path.dirname(currentDbPath());
}

function currentDbBackupPath(): string {
  return process.env.CONSENTRY_DB_BACKUP_PATH ?? `${currentDbPath()}.backup`;
}

function getDbBackupIntervalHours(): number {
  const raw = process.env.CONSENTRY_DB_BACKUP_INTERVAL_HOURS;
  const parsed = raw ? Number.parseFloat(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DB_BACKUP_INTERVAL_HOURS;
}

function shouldRefreshDbBackup(backupPath: string, nowMs: number): boolean {
  try {
    const stats = fs.statSync(backupPath);
    const maxAgeMs = getDbBackupIntervalHours() * 60 * 60 * 1000;
    return (nowMs - stats.mtimeMs) >= maxAgeMs;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return true;
    }
    throw err;
  }
}

function writeBackupFile(targetPath: string, bytes: Buffer): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  fs.writeFileSync(tmpPath, bytes);
  fs.renameSync(tmpPath, targetPath);
}

function readExistingDbBytesForBackup(dbPath: string): Buffer | null {
  try {
    const bytes = fs.readFileSync(dbPath);
    if (bytes.length === 0) return null;
    if (!isSQLiteDatabase(bytes)) {
      throw new Error(
        `Refusing to back up invalid SQLite database at ${dbPath}.${describeInvalidDatabase(bytes)}`
      );
    }
    return bytes;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

const DEFAULT_PENDING_CONSENT_TTL_HOURS = 5;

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
    source        TEXT,     -- catalog | ai | manual | unclassified (placeholder, awaiting classification)
    created_at    DATETIME,
    updated_at    DATETIME
  );

  CREATE TABLE IF NOT EXISTS decision_events (
    id                   TEXT PRIMARY KEY,
    session_id           TEXT,
    agent_id             TEXT,
    agent_name           TEXT,
    server_id            TEXT,
    surface_kind         TEXT,
    surface_label        TEXT,
    tool_name            TEXT,
    tool_args_hash       TEXT,
    tool_args_json       TEXT,
    human_summary        TEXT,     -- plain-English sentence from toolSummarizer
    risk_category        TEXT,     -- filesystem | network | publish | persistence | server
    risk_level           TEXT,     -- low | medium | high
    tool_domain          TEXT,
    operation_type       TEXT,
    target_type          TEXT,
    target_scope         TEXT,
    classification_confidence TEXT,
    policy_rule_triggered TEXT,
    consent_id           TEXT,
    decision             TEXT,     -- allowed | blocked | allowed_once | allowed_session
    timestamp            DATETIME
  );

  CREATE INDEX IF NOT EXISTS tool_annotations_lookup
    ON tool_annotations(server_id, tool_name);

  -- One row per policy rule evaluated for a tool call.
  -- The parent decision_events row reflects the strictest result;
  -- this table preserves all rules so the dashboard can show counts and breakdowns.
  CREATE TABLE IF NOT EXISTS decision_event_rules (
    id                TEXT PRIMARY KEY,
    decision_event_id TEXT,
    rule_triggered    TEXT,
    risk_category     TEXT,
    risk_level        TEXT,
    reason            TEXT
  );

  CREATE INDEX IF NOT EXISTS decision_event_rules_event
    ON decision_event_rules(decision_event_id);

  CREATE TABLE IF NOT EXISTS consent_records (
    id                TEXT PRIMARY KEY,
    decision_event_id TEXT,
    session_id        TEXT,
    server_id         TEXT,
    surface_kind      TEXT,
    surface_label     TEXT,
    tool_name         TEXT,
    tool_args_hash    TEXT,     -- hash of arguments for matching retries
    execution_summary TEXT,     -- JSON: raw tool arguments
    human_summary     TEXT,     -- plain-English sentence from toolSummarizer
    risk_category     TEXT,
    risk_level        TEXT,
    tool_domain       TEXT,
    operation_type    TEXT,
    target_type       TEXT,
    target_scope      TEXT,
    classification_confidence TEXT,
    status            TEXT,     -- pending | approved | denied | expired
    scope             TEXT,     -- once | session
    resolved_by       TEXT,     -- dashboard | cli | slack | telegram
    created_at        DATETIME,
    expires_at        DATETIME,
    resolved_at       DATETIME
  );

  -- Tracks when the intent gate bounces a tool call back to the model.
  -- Separate from decision_events to avoid cluttering the audit trail.
  CREATE TABLE IF NOT EXISTS intent_bounces (
    id            TEXT PRIMARY KEY,
    session_id    TEXT,
    server_id     TEXT,
    tool_name     TEXT,
    bounce_count  INTEGER,      -- which bounce this was (1, 2, 3)
    fell_through  BOOLEAN,      -- true if max bounces reached and call was let through
    timestamp     DATETIME
  );

  -- Cached tool metadata: descriptions, schemas, and AI-resolved risk classifications.
  -- Populated by tools/list interception (local proxy), hook encounters (remote connectors),
  -- or manual import. AI classification is a one-time cost per unknown tool.
  CREATE TABLE IF NOT EXISTS tool_metadata (
    tool_name         TEXT NOT NULL,            -- canonical name (e.g. gcal_create_event, notion-search)
    connector_id      TEXT NOT NULL DEFAULT '', -- server_id (local) or UUID (remote connector)
    connector_name    TEXT,              -- human-readable: "Google Calendar", "Notion", etc.
    description       TEXT,              -- full tool description from tools/list or registry
    parameters_json   TEXT,              -- JSON schema of accepted parameters
    risk_type         TEXT,              -- AI/catalog-resolved: filesystem_path | network_target | etc. (null until classified)
    risk_subtype      TEXT,              -- read | write | delete | execute | etc.
    risk_confidence   TEXT,              -- high | medium | low
    classified_by     TEXT,              -- catalog | ai | manual | unclassified (placeholder, awaiting classification)
    model_used        TEXT,              -- which model classified (null unless classified_by = 'ai')
    classification_error TEXT,           -- last AI classification failure (e.g. "http 402", "timeout") — null on success; surfaced to the user so they know WHY a tool is unclassified
    created_at        DATETIME,
    updated_at        DATETIME,
    -- Composite key: the same tool name can exist on different connectors and
    -- must NOT collide. A tool_name-only PK collapsed them, cross-wiring one
    -- connector's description/classification onto another's.
    PRIMARY KEY (tool_name, connector_id)
  );

  CREATE TABLE IF NOT EXISTS hook_observations (
    id                TEXT PRIMARY KEY,
    raw_tool_name     TEXT,
    parsed_tool_name  TEXT,
    server_key        TEXT,
    server_id         TEXT,
    origin_kind       TEXT,              -- mcp_remote | mcp_named | extension_named | unrecognized
    client_context    TEXT,              -- claude_code | unknown
    surface_kind      TEXT,
    surface_label     TEXT,
    session_id        TEXT,
    payload_json      TEXT,
    observed_at       DATETIME
  );

  CREATE INDEX IF NOT EXISTS hook_observations_observed_at
    ON hook_observations(observed_at DESC);
`;

const MIGRATIONS = [
  `ALTER TABLE consent_records  ADD COLUMN human_summary TEXT`,
  `ALTER TABLE decision_events  ADD COLUMN human_summary TEXT`,
  `ALTER TABLE decision_events  RENAME COLUMN extracted_target TO tool_args_json`,
  `ALTER TABLE servers           ADD COLUMN registry_identifier TEXT`,
  `ALTER TABLE servers           ADD COLUMN source TEXT`,
  // decision_event_rules is created via SCHEMA (CREATE TABLE IF NOT EXISTS) on all instances.
  // No ALTER needed — new table, not a column addition.

  // Step 11: intent fields — nullable, advisory only (never influence enforcement)
  `ALTER TABLE decision_events ADD COLUMN task_id TEXT`,
  `ALTER TABLE decision_events ADD COLUMN agent_name TEXT`,
  `ALTER TABLE decision_events ADD COLUMN declared_intent_type TEXT`,
  `ALTER TABLE decision_events ADD COLUMN declared_intent_types TEXT`,
  `ALTER TABLE decision_events ADD COLUMN declared_intent TEXT`,
  `ALTER TABLE decision_events ADD COLUMN intent_match TEXT`,
  `ALTER TABLE decision_events ADD COLUMN intent_match_reason TEXT`,
  `ALTER TABLE decision_events ADD COLUMN intent_analysis_tier TEXT`,
  `ALTER TABLE decision_events ADD COLUMN risk_subtype TEXT`,
  `ALTER TABLE decision_events ADD COLUMN subtype_confidence TEXT`,
  `ALTER TABLE decision_events ADD COLUMN tool_domain TEXT`,
  `ALTER TABLE decision_events ADD COLUMN operation_type TEXT`,
  `ALTER TABLE decision_events ADD COLUMN target_type TEXT`,
  `ALTER TABLE decision_events ADD COLUMN target_scope TEXT`,
  `ALTER TABLE decision_events ADD COLUMN classification_confidence TEXT`,
  `ALTER TABLE decision_events ADD COLUMN surface_kind TEXT`,
  `ALTER TABLE decision_events ADD COLUMN surface_label TEXT`,
  `ALTER TABLE decision_events ADD COLUMN tool_args_hash TEXT`,

  // Subtype detection: finer-grained action classification within a risk category
  `ALTER TABLE tool_annotations ADD COLUMN risk_subtype TEXT`,
  `ALTER TABLE tool_annotations ADD COLUMN subtype_confidence TEXT`,

  `ALTER TABLE consent_records ADD COLUMN risk_subtype TEXT`,
  `ALTER TABLE consent_records ADD COLUMN subtype_confidence TEXT`,
  `ALTER TABLE consent_records ADD COLUMN tool_domain TEXT`,
  `ALTER TABLE consent_records ADD COLUMN operation_type TEXT`,
  `ALTER TABLE consent_records ADD COLUMN target_type TEXT`,
  `ALTER TABLE consent_records ADD COLUMN target_scope TEXT`,
  `ALTER TABLE consent_records ADD COLUMN classification_confidence TEXT`,
  `ALTER TABLE consent_records ADD COLUMN server_id TEXT`,
  `ALTER TABLE consent_records ADD COLUMN agent_name TEXT`,
  `ALTER TABLE consent_records ADD COLUMN task_id TEXT`,
  `ALTER TABLE consent_records ADD COLUMN declared_intent_types TEXT`,
  `ALTER TABLE consent_records ADD COLUMN declared_intent TEXT`,
  `ALTER TABLE consent_records ADD COLUMN intent_match TEXT`,
  `ALTER TABLE consent_records ADD COLUMN intent_match_reason TEXT`,
  `ALTER TABLE consent_records ADD COLUMN intent_analysis_tier TEXT`,
  `ALTER TABLE consent_records ADD COLUMN expires_at DATETIME`,
  `ALTER TABLE consent_records ADD COLUMN surface_kind TEXT`,
  `ALTER TABLE consent_records ADD COLUMN surface_label TEXT`,
  `ALTER TABLE consent_records ADD COLUMN decision_event_id TEXT`,
  `ALTER TABLE hook_observations ADD COLUMN surface_kind TEXT`,
  `ALTER TABLE hook_observations ADD COLUMN surface_label TEXT`,
  `ALTER TABLE hook_observations ADD COLUMN client_context TEXT`,
  `ALTER TABLE tool_metadata ADD COLUMN classification_error TEXT`,
  `UPDATE consent_records
   SET expires_at = datetime(created_at, '+' || ${DEFAULT_PENDING_CONSENT_TTL_HOURS} || ' hours')
   WHERE expires_at IS NULL`,
  `DELETE FROM tool_annotations
   WHERE rowid NOT IN (
     SELECT MAX(rowid)
     FROM tool_annotations
     GROUP BY server_id, tool_name, argument_name
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS tool_annotations_unique
   ON tool_annotations(server_id, tool_name, argument_name)`,
  `UPDATE decision_events
   SET agent_name = (
     SELECT s.agent_name
     FROM sessions s
     WHERE s.id = decision_events.session_id
   )
   WHERE (agent_name IS NULL OR TRIM(agent_name) = '')
     AND session_id IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM sessions s
       WHERE s.id = decision_events.session_id
         AND s.agent_name IS NOT NULL
         AND TRIM(s.agent_name) != ''
     )`,
  `UPDATE decision_events
   SET agent_id = (
     SELECT s.agent_id
     FROM sessions s
     WHERE s.id = decision_events.session_id
   )
   WHERE (agent_id IS NULL OR TRIM(agent_id) = '')
     AND session_id IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM sessions s
       WHERE s.id = decision_events.session_id
         AND s.agent_id IS NOT NULL
         AND TRIM(s.agent_id) != ''
     )`,
  `DELETE FROM decision_event_rules
   WHERE rowid NOT IN (
     SELECT MAX(rowid)
     FROM decision_event_rules
     GROUP BY decision_event_id, rule_triggered, risk_category, risk_level, reason
   )`,
  `CREATE INDEX IF NOT EXISTS decision_events_tool_hash
   ON decision_events(tool_name, tool_args_hash, session_id, timestamp)`,
  `CREATE INDEX IF NOT EXISTS consent_records_decision_event_id
   ON consent_records(decision_event_id)`,
  // The verb-prefix heuristic classifier was removed; "heuristic" was only ever
  // a placeholder for tools awaiting real classification. Normalize legacy rows
  // to "unclassified" so the data model no longer implies a heuristic source.
  `UPDATE tool_metadata SET classified_by = 'unclassified' WHERE classified_by = 'heuristic'`,
  `UPDATE tool_annotations SET source = 'unclassified' WHERE source = 'heuristic'`,
];

/**
 * Re-key tool_metadata from PRIMARY KEY(tool_name) to PRIMARY KEY(tool_name,
 * connector_id). SQLite can't change a primary key in place, so this rebuilds
 * the table. Guarded + idempotent: it inspects the live schema and returns
 * early once the composite key is in place, so it's safe to run every startup.
 */
function migrateToolMetadataCompositeKey(db: {
  exec(sql: string): Array<{ columns: string[]; values: unknown[][] }>;
}): void {
  let currentSql = "";
  try {
    const res = db.exec(
      "SELECT sql FROM sqlite_master WHERE type='table' AND name='tool_metadata'",
    );
    currentSql = (res?.[0]?.values?.[0]?.[0] as string | undefined) ?? "";
  } catch {
    return;
  }
  if (!currentSql) return;
  if (/PRIMARY KEY\s*\(\s*tool_name\s*,\s*connector_id\s*\)/i.test(currentSql)) {
    return; // already composite — nothing to do
  }

  try {
    db.exec(`
      BEGIN TRANSACTION;
      CREATE TABLE tool_metadata__rekey (
        tool_name         TEXT NOT NULL,
        connector_id      TEXT NOT NULL DEFAULT '',
        connector_name    TEXT,
        description       TEXT,
        parameters_json   TEXT,
        risk_type         TEXT,
        risk_subtype      TEXT,
        risk_confidence   TEXT,
        classified_by     TEXT,
        model_used        TEXT,
        created_at        DATETIME,
        updated_at        DATETIME,
        PRIMARY KEY (tool_name, connector_id)
      );
      INSERT OR IGNORE INTO tool_metadata__rekey
        (tool_name, connector_id, connector_name, description, parameters_json,
         risk_type, risk_subtype, risk_confidence, classified_by, model_used,
         created_at, updated_at)
        SELECT tool_name, COALESCE(connector_id, ''), connector_name, description,
               parameters_json, risk_type, risk_subtype, risk_confidence,
               classified_by, model_used, created_at, updated_at
        FROM tool_metadata;
      DROP TABLE tool_metadata;
      ALTER TABLE tool_metadata__rekey RENAME TO tool_metadata;
      COMMIT;
    `);
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* nothing to roll back */
    }
    process.stderr.write(
      `[consentry] tool_metadata composite-key migration failed: ${String(err)}\n`,
    );
  }
}

// ---------------------------------------------------------------------------
// Compatibility wrapper: mimics better-sqlite3's synchronous API so calling
// code (proxy, policy, annotations, api, config) doesn't need to change.
// ---------------------------------------------------------------------------

interface PreparedStatement {
  run(...params: unknown[]): { changes: number };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}

export interface WrappedDatabase {
  prepare(sql: string): PreparedStatement;
  exec(sql: string): void;
  pragma(directive: string): unknown;
  transaction<T>(fn: (rows: T[]) => void): (rows: T[]) => void;
  /** Re-read the DB file from disk to pick up changes from other processes. */
  refresh(): void;
  /** Save in-memory DB to disk. */
  save(): void;
}

let _sqlJs: Awaited<ReturnType<typeof initSqlJs>> | null = null;

function isSQLiteDatabase(bytes: Uint8Array): boolean {
  return Buffer.from(bytes.subarray(0, 16)).equals(
    Buffer.from('SQLite format 3\0', 'binary')
  );
}

function describeInvalidDatabase(bytes: Uint8Array): string {
  const preview = Buffer.from(bytes.subarray(0, 64))
    .toString('utf8')
    .replace(/\s+/g, ' ')
    .trim();

  return preview ? ` First bytes decode as: ${JSON.stringify(preview)}.` : '';
}

function loadFromDisk(): Uint8Array | null {
  const dbPath = currentDbPath();
  try {
    const bytes = fs.readFileSync(dbPath);

    if (bytes.length === 0) {
      return null;
    }

    if (!isSQLiteDatabase(bytes)) {
      throw new Error(
        `Refusing to open invalid SQLite database at ${dbPath}.${describeInvalidDatabase(bytes)}`
      );
    }

    return new Uint8Array(bytes);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return null; // file doesn't exist yet
    }

    throw err;
  }
}

function saveToDisk(db: SqlJsDatabase): void {
  const dbPath = currentDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const backupPath = currentDbBackupPath();
  const shouldRotateBackup = shouldRefreshDbBackup(backupPath, Date.now());
  const previousBytesForBackup = shouldRotateBackup
    ? readExistingDbBytesForBackup(dbPath)
    : null;

  // Use a unique temp file per save so concurrent hook processes do not
  // clobber each other's staging file between write and rename.
  const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  const bytes = Buffer.from(db.export());

  fs.writeFileSync(tmpPath, bytes);
  fs.renameSync(tmpPath, dbPath);
  try {
    if (shouldRotateBackup) {
      writeBackupFile(backupPath, previousBytesForBackup ?? bytes);
    }
  } catch (err) {
    process.stderr.write(
      `[consentry] DB backup refresh failed (non-fatal): ${formatDbError(err)}\n`,
    );
  }
}

function toNamedParams(params: unknown[]): Record<string, unknown> | undefined {
  // better-sqlite3 accepts either positional (?-style) or a single object with named params
  if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null && !Array.isArray(params[0])) {
    // Named params: { id: 'abc', toolName: 'foo' } → { '@id': 'abc', '@toolName': 'foo' }
    const obj = params[0] as Record<string, unknown>;
    const named: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      named[`@${k}`] = v;
    }
    return named;
  }
  return undefined;
}

function rowsToObjects(stmt: ReturnType<SqlJsDatabase['prepare']>): Record<string, unknown>[] {
  const results: Record<string, unknown>[] = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject() as Record<string, unknown>);
  }
  return results;
}

function createWrapper(db: SqlJsDatabase): WrappedDatabase {
  // Mutable reference so refreshDb() can swap the underlying db
  let _inner = db;
  // When true, PreparedStatement.run() and exec() skip reload/save — the
  // transaction wrapper handles both (reload before BEGIN, save after COMMIT).
  // Without this, run()'s reloadBeforeWrite() replaces _inner mid-transaction,
  // destroying the BEGIN TRANSACTION context and causing COMMIT/ROLLBACK to fail.
  let _inTransaction = false;

  // Re-read from disk before mutating, so we don't overwrite other processes' writes
  function reloadBeforeWrite(): void {
    if (!_sqlJs) return;
    const buffer = loadFromDisk();
    if (buffer) {
      _inner.close();
      _inner = new _sqlJs.Database(buffer);
    }
  }

  const wrapper: WrappedDatabase = {
    prepare(sql: string): PreparedStatement {
      return {
        run(...params: unknown[]) {
          if (!_inTransaction) reloadBeforeWrite();
          const named = toNamedParams(params);
          if (named) {
            _inner.run(sql, named as any);
          } else {
            _inner.run(sql, params as any);
          }
          const changes = _inner.getRowsModified();
          if (!_inTransaction) saveToDisk(_inner);
          return { changes };
        },
        get(...params: unknown[]) {
          const stmt = _inner.prepare(sql);
          const named = toNamedParams(params);
          if (named) {
            stmt.bind(named as any);
          } else if (params.length > 0) {
            stmt.bind(params as any);
          }
          const result = stmt.step() ? (stmt.getAsObject() as Record<string, unknown>) : undefined;
          stmt.free();
          return result;
        },
        all(...params: unknown[]) {
          const stmt = _inner.prepare(sql);
          const named = toNamedParams(params);
          if (named) {
            stmt.bind(named as any);
          } else if (params.length > 0) {
            stmt.bind(params as any);
          }
          const results = rowsToObjects(stmt);
          stmt.free();
          return results;
        },
      };
    },

    exec(sql: string): void {
      if (!_inTransaction) reloadBeforeWrite();
      _inner.exec(sql);
      if (!_inTransaction) saveToDisk(_inner);
    },

    pragma(directive: string): unknown {
      const results = _inner.exec(`PRAGMA ${directive}`);
      if (results.length > 0 && results[0].values.length > 0) {
        return results[0].values[0][0];
      }
      return undefined;
    },

    transaction<T>(fn: (rows: T[]) => void): (rows?: T[]) => void {
      return (rows?: T[]) => {
        reloadBeforeWrite();
        _inner.run('BEGIN TRANSACTION');
        _inTransaction = true;
        try {
          fn(rows ?? ([] as T[]));
          _inTransaction = false;
          _inner.run('COMMIT');
          saveToDisk(_inner);
        } catch (err) {
          _inTransaction = false;
          _inner.run('ROLLBACK');
          throw err;
        }
      };
    },

    refresh(): void {
      if (!_sqlJs) return;
      const buffer = loadFromDisk();
      if (buffer) {
        _inner.close();
        _inner = new _sqlJs.Database(buffer);
      }
    },

    save(): void {
      saveToDisk(_inner);
    },
  };

  return wrapper;
}

// ---------------------------------------------------------------------------
// Initialization & singleton
// ---------------------------------------------------------------------------

let _db: WrappedDatabase | null = null;
let _initPromise: Promise<void> | null = null;

function formatDbError(err: unknown): string {
  if (err instanceof Error) return err.stack || err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return util.inspect(err, { depth: 4, breakLength: 120 });
  }
}

/** Must be called (and awaited) once before any getDb() calls. */
export async function initDatabase(): Promise<void> {
  if (_db) return;
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    _sqlJs = await initSqlJs();
    fs.mkdirSync(currentDbDir(), { recursive: true });

    const buffer = loadFromDisk();
    const db = buffer ? new _sqlJs.Database(buffer) : new _sqlJs.Database();

    // Schema creation
    db.exec(SCHEMA);

    // Migrations
    for (const sql of MIGRATIONS) {
      try { db.exec(sql); } catch { /* column already exists — safe to ignore */ }
    }

    // Re-key tool_metadata from PK(tool_name) → PK(tool_name, connector_id).
    // Can't be expressed as a plain ALTER, so it's a guarded table rebuild.
    migrateToolMetadataCompositeKey(db);

    // Reap stale sessions — close out any sessions with no end_time that have been
    // idle for over 5 minutes.  These are leftovers from processes killed with SIGKILL
    // or abrupt process-group kills where the signal handlers never fired.
    try {
      db.run(`
        UPDATE sessions
        SET end_time = COALESCE(
          (SELECT MAX(timestamp) FROM decision_events WHERE session_id = sessions.id),
          (SELECT MAX(created_at) FROM consent_records WHERE session_id = sessions.id),
          start_time
        )
        WHERE end_time IS NULL
          AND start_time < datetime('now', '-5 minutes')
      `);
      const reaped = db.getRowsModified();
      if (reaped > 0) {
        process.stderr.write(`[consentry] reaped ${reaped} stale session(s)\n`);
      }
    } catch { /* non-critical — don't block startup */ }

    saveToDisk(db);
    _db = createWrapper(db);
  })();

  return _initPromise;
}

/** Synchronous DB access — throws if initDatabase() hasn't completed. */
export function getDb(): WrappedDatabase {
  if (!_db) throw new Error('Database not initialized. Call await initDatabase() first.');
  return _db;
}

/**
 * Re-read the DB file from disk. Call this before reads that need fresh data
 * from other processes (e.g. consent lookups after CLI approval).
 */
export function refreshDb(): void {
  if (!_db || !_sqlJs) return;
  _db.refresh();
}

function parseToolArgsObject(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'string' || raw.trim() === '') return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

type ConsentReferenceRepairResult = {
  eventHashesBackfilled: number;
  consentEventIdsBackfilled: number;
  eventConsentIdsBackfilled: number;
};

type ReconcileConsentReferencesOptions = {
  consentId?: string;
};

export function reconcileConsentReferences(
  options: ReconcileConsentReferencesOptions = {},
): ConsentReferenceRepairResult {
  if (!_db) {
    return {
      eventHashesBackfilled: 0,
      consentEventIdsBackfilled: 0,
      eventConsentIdsBackfilled: 0,
    };
  }

  refreshDb();
  const db = getDb();
  let eventHashesBackfilled = 0;
  let consentEventIdsBackfilled = 0;
  let eventConsentIdsBackfilled = 0;
  const consentIdFilter = options.consentId?.trim() || null;

  const eventHashRows = db.prepare(
    `SELECT id, tool_args_json
     FROM decision_events
     WHERE tool_args_hash IS NULL OR TRIM(tool_args_hash) = ''`,
  ).all() as Array<{ id: string; tool_args_json: string | null }>;

  for (const row of eventHashRows) {
    const parsedArgs = parseToolArgsObject(row.tool_args_json);
    if (parsedArgs === null) continue;
    const toolArgsHash = hashToolArgs(parsedArgs);
    eventHashesBackfilled += db.prepare(
      `UPDATE decision_events
       SET tool_args_hash = ?
       WHERE id = ?
         AND (tool_args_hash IS NULL OR TRIM(tool_args_hash) = '')`,
    ).run(toolArgsHash, row.id).changes;
  }

  const directConsentLinkChanges = consentIdFilter
    ? db.prepare(
        `UPDATE consent_records
         SET decision_event_id = (
           SELECT de.id
           FROM decision_events de
           WHERE de.consent_id = consent_records.id
           ORDER BY de.timestamp DESC
           LIMIT 1
         )
         WHERE id = ?
           AND (decision_event_id IS NULL OR TRIM(decision_event_id) = '')
           AND EXISTS (
             SELECT 1
             FROM decision_events de
             WHERE de.consent_id = consent_records.id
           )`,
      ).run(consentIdFilter).changes
    : db.prepare(
        `UPDATE consent_records
         SET decision_event_id = (
           SELECT de.id
           FROM decision_events de
           WHERE de.consent_id = consent_records.id
           ORDER BY de.timestamp DESC
           LIMIT 1
         )
         WHERE (decision_event_id IS NULL OR TRIM(decision_event_id) = '')
           AND EXISTS (
             SELECT 1
             FROM decision_events de
             WHERE de.consent_id = consent_records.id
           )`,
      ).run().changes;
  consentEventIdsBackfilled += directConsentLinkChanges;

  type ConsentCandidate = {
    id: string;
    decision_event_id: string | null;
    session_id: string | null;
    server_id: string | null;
    tool_name: string;
    tool_args_hash: string | null;
    created_at: string;
  };
  const consentRows = (consentIdFilter
    ? db.prepare(
        `SELECT id, decision_event_id, session_id, server_id, tool_name, tool_args_hash, created_at
         FROM consent_records
         WHERE id = ?`,
      ).all(consentIdFilter)
    : db.prepare(
        `SELECT id, decision_event_id, session_id, server_id, tool_name, tool_args_hash, created_at
         FROM consent_records
         WHERE (decision_event_id IS NULL OR TRIM(decision_event_id) = '')
            OR EXISTS (
              SELECT 1
              FROM decision_events de
              WHERE de.id = consent_records.decision_event_id
                AND COALESCE(de.consent_id, '') != consent_records.id
            )`,
      ).all()) as ConsentCandidate[];

  for (const consent of consentRows) {
    if (!consent.tool_args_hash || !consent.tool_name) continue;

    const eventCandidates = db.prepare(
      `SELECT id, session_id, server_id, consent_id, timestamp, tool_args_hash
       FROM decision_events
       WHERE tool_name = ?
         AND tool_args_hash = ?
         AND decision IN ('require_consent', 'pending')
         AND timestamp <= ?
       ORDER BY timestamp DESC
       LIMIT 25`,
    ).all(consent.tool_name, consent.tool_args_hash, consent.created_at) as Array<{
      id: string;
      session_id: string | null;
      server_id: string | null;
      consent_id: string | null;
      timestamp: string;
      tool_args_hash: string | null;
    }>;

    const match = eventCandidates.find((candidate) => {
      if (consent.session_id && candidate.session_id !== consent.session_id) return false;
      if (consent.server_id && candidate.server_id !== consent.server_id) return false;
      return true;
    });

    if (!match) continue;

    if (!consent.decision_event_id || consent.decision_event_id !== match.id) {
      consentEventIdsBackfilled += db.prepare(
        `UPDATE consent_records
         SET decision_event_id = ?
         WHERE id = ?
           AND COALESCE(decision_event_id, '') != ?`,
      ).run(match.id, consent.id, match.id).changes;
    }

    if (match.consent_id !== consent.id) {
      eventConsentIdsBackfilled += db.prepare(
        `UPDATE decision_events
         SET consent_id = ?
         WHERE id = ?
           AND COALESCE(consent_id, '') != ?`,
      ).run(consent.id, match.id, consent.id).changes;
    }
  }

  type OrphanEvent = {
    id: string;
    session_id: string | null;
    server_id: string | null;
    tool_name: string;
    tool_args_hash: string | null;
    timestamp: string;
  };
  const orphanEvents = (consentIdFilter
    ? db.prepare(
        `SELECT de.id, de.session_id, de.server_id, de.tool_name, de.tool_args_hash, de.timestamp
         FROM decision_events de
         WHERE de.decision IN ('require_consent', 'pending')
           AND (de.consent_id IS NULL OR TRIM(de.consent_id) = '')
           AND EXISTS (
             SELECT 1
             FROM consent_records cr
             WHERE cr.id = ?
               AND cr.tool_name = de.tool_name
               AND COALESCE(cr.tool_args_hash, '') = COALESCE(de.tool_args_hash, '')
           )`,
      ).all(consentIdFilter)
    : db.prepare(
        `SELECT de.id, de.session_id, de.server_id, de.tool_name, de.tool_args_hash, de.timestamp
         FROM decision_events de
         WHERE de.decision IN ('require_consent', 'pending')
           AND (de.consent_id IS NULL OR TRIM(de.consent_id) = '')`,
      ).all()) as OrphanEvent[];

  for (const event of orphanEvents) {
    if (!event.tool_args_hash || !event.tool_name) continue;
    const matchingConsent = db.prepare(
      `SELECT id
       FROM consent_records
       WHERE tool_name = ?
         AND tool_args_hash = ?
         AND created_at <= ?
         AND (? IS NULL OR session_id = ?)
         AND (? IS NULL OR server_id = ?)
       ORDER BY created_at DESC
       LIMIT 1`,
    ).get(
      event.tool_name,
      event.tool_args_hash,
      event.timestamp,
      event.session_id,
      event.session_id,
      event.server_id,
      event.server_id,
    ) as { id: string } | undefined;

    if (!matchingConsent?.id) continue;
    eventConsentIdsBackfilled += db.prepare(
      `UPDATE decision_events
       SET consent_id = ?
       WHERE id = ?
         AND COALESCE(consent_id, '') != ?`,
    ).run(matchingConsent.id, event.id, matchingConsent.id).changes;
  }

  const reverseEventLinkChanges = consentIdFilter
    ? db.prepare(
        `UPDATE decision_events
         SET consent_id = (
           SELECT cr.id
           FROM consent_records cr
           WHERE cr.decision_event_id = decision_events.id
           ORDER BY cr.created_at DESC
           LIMIT 1
         )
         WHERE decision IN ('require_consent', 'pending')
           AND (consent_id IS NULL OR TRIM(consent_id) = '')
           AND EXISTS (
             SELECT 1
             FROM consent_records cr
             WHERE cr.id = ?
               AND cr.decision_event_id = decision_events.id
           )`,
      ).run(consentIdFilter).changes
    : db.prepare(
        `UPDATE decision_events
         SET consent_id = (
           SELECT cr.id
           FROM consent_records cr
           WHERE cr.decision_event_id = decision_events.id
           ORDER BY cr.created_at DESC
           LIMIT 1
         )
         WHERE decision IN ('require_consent', 'pending')
           AND (consent_id IS NULL OR TRIM(consent_id) = '')
           AND EXISTS (
             SELECT 1
             FROM consent_records cr
             WHERE cr.decision_event_id = decision_events.id
           )`,
      ).run().changes;
  eventConsentIdsBackfilled += reverseEventLinkChanges;

  return {
    eventHashesBackfilled,
    consentEventIdsBackfilled,
    eventConsentIdsBackfilled,
  };
}

function getPendingConsentTtlHours(): number {
  const raw = process.env.CONSENTRY_PENDING_CONSENT_TTL_HOURS;
  const parsed = raw ? Number.parseFloat(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_PENDING_CONSENT_TTL_HOURS;
}

export function getPendingConsentExpirySql(): string {
  return `datetime('now', '-' || ? || ' hours')`;
}

export function computePendingConsentExpiresAtSql(): string {
  return `datetime('now', '+' || ? || ' hours')`;
}

const VALID_SQL_ALIASES = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function getEffectiveConsentStatusCase(alias = "consent_records"): string {
  if (!VALID_SQL_ALIASES.test(alias)) {
    throw new Error(`Invalid SQL alias: ${JSON.stringify(alias)}`);
  }
  return `CASE
    WHEN ${alias}.status = 'pending'
      AND ${alias}.expires_at IS NOT NULL
      AND ${alias}.expires_at <= datetime('now')
    THEN 'expired'
    ELSE ${alias}.status
  END`;
}

export function expireStaleConsentRequests(): number {
  if (!_db) return 0;

  try {
    const ttlHours = getPendingConsentTtlHours();
    const info = _db
      .prepare(
        `UPDATE consent_records
         SET status = 'expired',
             resolved_by = COALESCE(resolved_by, 'system'),
             resolved_at = datetime('now')
         WHERE status = 'pending'
           AND COALESCE(expires_at, datetime(created_at, '+' || ? || ' hours')) <= datetime('now')`,
      )
      .run(String(ttlHours));

    return info.changes;
  } catch (err) {
    process.stderr.write(
      `[consentry] stale consent expiry failed (non-fatal): ${formatDbError(err)}\n`,
    );
    return 0;
  }
}

// Exposed for display/logging only. Resolves the path fresh so it reflects any
// CONSENTRY_DB_PATH override in effect at call time.
export function getDbPath(): string {
  return currentDbPath();
}

export function getDbBackupPath(): string {
  return currentDbBackupPath();
}
