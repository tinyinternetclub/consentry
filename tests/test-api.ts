import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { hashToolArgs } from "../src/utils/index.js";
// NOTE: do NOT statically import ../src/api or ../src/db here. Those load the DB
// module, which resolves CONSENTRY_DB_PATH; a static import is hoisted above the
// before() that sets the test env, so it would bind to the real database. Import
// them dynamically inside before() (below) after the env is set. The DB module
// now resolves its path lazily too, but keep this dynamic for clarity/safety.
let summarizeToolGist: typeof import("../src/api/index.js").summarizeToolGist;

let cleanupDir = "";
let listEvents: typeof import("../src/api/index.js").listEvents;
let getEventsMetadata: typeof import("../src/api/index.js").getEventsMetadata;
let getDbRef: typeof import("../src/db/index.js").getDb;
let isConnectedCardamomConnectorStatus: typeof import("../src/api/index.js").isConnectedCardamomConnectorStatus;

before(async () => {
  cleanupDir = await mkdtemp(path.join(os.tmpdir(), "consentry-api-test-"));
  process.env.CONSENTRY_DB_PATH = path.join(cleanupDir, "consentry.db");

  const [{ initDatabase, getDb }, api] = await Promise.all([
    import("../src/db/index.js"),
    import("../src/api/index.js"),
  ]);
  getDbRef = getDb;
  listEvents = api.listEvents;
  getEventsMetadata = api.getEventsMetadata;
  isConnectedCardamomConnectorStatus = api.isConnectedCardamomConnectorStatus;
  summarizeToolGist = api.summarizeToolGist;

  await initDatabase();

  const db = getDb();
  db.exec(`
    DELETE FROM consent_records;
    DELETE FROM decision_event_rules;
    DELETE FROM decision_events;
    DELETE FROM sessions;
    DELETE FROM servers;
    DELETE FROM tool_metadata;
  `);

  db.prepare(`
    INSERT INTO sessions (id, agent_id, agent_name, trigger_source, start_time)
    VALUES (?, ?, ?, ?, ?)
  `).run("session-1", "agent-1", "Alpha", "manual", "2026-05-10T09:00:00.000Z");
  db.prepare(`
    INSERT INTO sessions (id, agent_id, agent_name, trigger_source, start_time)
    VALUES (?, ?, ?, ?, ?)
  `).run("session-2", "agent-2", "Bravo", "scheduled", "2026-05-10T09:05:00.000Z");

  db.prepare(`INSERT INTO servers (id, name) VALUES (?, ?)`).run("server-1", "GitHub");
  db.prepare(`INSERT INTO servers (id, name) VALUES (?, ?)`).run("server-2", "Notion");

  const insertEvent = db.prepare(`
    INSERT INTO decision_events (
      id, session_id, agent_id, server_id, tool_name, tool_args_json,
      human_summary, risk_category, risk_level, policy_rule_triggered,
      consent_id, decision, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEvent.run("event-1", "session-1", "agent-1", "server-1", "github.create_issue", "{}", "Created an issue", "filesystem", "low", "filesystem_read", null, "allowed", "2026-05-10T10:00:00.000Z");
  insertEvent.run("event-2", "session-1", "agent-1", "server-1", "github.deploy", "{}", "Requested approval", "network", "medium", "network_write", "consent-2", "require_consent", "2026-05-10T10:05:00.000Z");
  insertEvent.run("event-3", "session-2", "agent-2", "server-2", "notion.delete_page", "{}", "Blocked page deletion", "filesystem", "high", "filesystem_delete", null, "blocked", "2026-05-10T10:10:00.000Z");
  insertEvent.run("event-4", "session-2", "agent-2", "server-2", "notion.sync", "{}", "Pending sync approval", "network", "medium", "network_write", "consent-4", "pending", "2026-05-10T10:15:00.000Z");
  insertEvent.run("event-5", "session-1", "agent-1", "server-1", "github.merge", "{}", "Session-scoped approval", "network", "medium", "network_write", null, "allowed_session", "2026-05-10T10:20:00.000Z");
  insertEvent.run("event-6", "session-2", "agent-2", "server-2", "notion.archive_page", "{}", "Expired approval request", "filesystem", "medium", "filesystem_write", "consent-6", "require_consent", "2026-05-10T10:25:00.000Z");

  const insertConsent = db.prepare(`
    INSERT INTO consent_records (
      id, session_id, server_id, tool_name, status, scope, created_at, expires_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertConsent.run("consent-2", "session-1", "server-1", "github.deploy", "denied", "once", "2026-05-10T10:04:00.000Z", "2026-05-10T15:04:00.000Z", "2026-05-10T10:06:00.000Z");
  insertConsent.run("consent-4", "session-2", "server-2", "notion.sync", "pending", "once", "2026-05-10T10:14:00.000Z", "2999-05-10T15:14:00.000Z", null);
  insertConsent.run("consent-6", "session-2", "server-2", "notion.archive_page", "pending", "once", "2026-05-10T10:24:00.000Z", "2000-05-10T15:24:00.000Z", null);
});

after(async () => {
  if (cleanupDir) {
    await rm(cleanupDir, { recursive: true, force: true });
  }
});

test("listEvents sorts status by display semantics", () => {
  const result = listEvents({ sort_by: "status", sort_dir: "asc", limit: "10" });
  assert.deepEqual(
    result.events.map((event) => event.id),
    ["event-1", "event-2", "event-4", "event-5", "event-6", "event-3"],
  );
});

test("listEvents sorts resolution by canonical outcome labels", () => {
  const result = listEvents({ sort_by: "resolution", sort_dir: "asc", limit: "10" });
  assert.deepEqual(
    result.events.map((event) => [event.id, event.resolution]),
    [
      ["event-1", "allow_once"],
      ["event-5", "allow_session"],
      ["event-3", "blocked"],
      ["event-2", "deny"],
      ["event-6", "expired"],
      ["event-4", "pending"],
    ],
  );
});

test("listEvents paginates and reports total count", () => {
  const result = listEvents({
    sort_by: "timestamp",
    sort_dir: "asc",
    page: "2",
    limit: "2",
    agent_name: "Bravo",
  });
  assert.equal(result.total, 3);
  assert.deepEqual(result.events.map((event) => event.id), ["event-6"]);
});

test("getEventsMetadata returns filter metadata", () => {
  const result = getEventsMetadata();
  assert.deepEqual(result.agents, ["Alpha", "Bravo"]);
  assert.deepEqual(result.servers, ["GitHub", "Notion"]);
  assert.deepEqual(result.categories, ["filesystem", "network"]);
});

test("listEvents repairs missing consent links before deriving resolution", () => {
  const db = getDbRef();
  const argsHash = hashToolArgs({ env: "prod" });

  db.prepare(`
    INSERT INTO decision_events (
      id, session_id, agent_id, server_id, tool_name, tool_args_json,
      human_summary, risk_category, risk_level, policy_rule_triggered,
      consent_id, decision, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "event-7",
    "session-1",
    "agent-1",
    "server-1",
    "github.deploy",
    '{"env":"prod"}',
    "Approval link drifted",
    "network",
    "medium",
    "network_write",
    null,
    "pending",
    "2026-05-10T10:30:00.000Z",
  );

  db.prepare(`
    INSERT INTO consent_records (
      id, session_id, server_id, tool_name, tool_args_hash, status, scope, created_at, expires_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "consent-7",
    "session-1",
    "server-1",
    "github.deploy",
    argsHash,
    "approved",
    "once",
    "2026-05-10T10:30:01.000Z",
    "2026-05-10T15:30:01.000Z",
    "2026-05-10T10:31:00.000Z",
  );

  const result = listEvents({ sort_by: "timestamp", sort_dir: "desc", limit: "20" });
  const repaired = result.events.find((event) => event.id === "event-7");

  assert.equal(repaired?.resolution, "allow_once");

  const linkedEvent = db.prepare(`SELECT consent_id, tool_args_hash FROM decision_events WHERE id = ?`).get("event-7") as {
    consent_id: string | null;
    tool_args_hash: string | null;
  };
  const linkedConsent = db.prepare(`SELECT decision_event_id FROM consent_records WHERE id = ?`).get("consent-7") as {
    decision_event_id: string | null;
  };

  assert.equal(linkedEvent.consent_id, "consent-7");
  assert.equal(linkedEvent.tool_args_hash, argsHash);
  assert.equal(linkedConsent.decision_event_id, "event-7");
});

test("cardamom connector status requires an active connected signal", () => {
  assert.equal(
    isConnectedCardamomConnectorStatus({
      isFetched: true,
      isAllowed: true,
      isEnabled: true,
      isAuthenticated: false,
    }),
    false,
  );

  assert.equal(
    isConnectedCardamomConnectorStatus({
      isFetched: true,
      isAllowed: true,
      isAuthenticated: true,
    }),
    true,
  );

  assert.equal(
    isConnectedCardamomConnectorStatus({
      isEnabled: true,
      isAuthenticated: false,
    }),
    false,
  );

  assert.equal(
    isConnectedCardamomConnectorStatus({
      isAuthenticated: true,
    }),
    true,
  );
});

test("summarizeToolGist: takes the first sentence when it ends within the cap", () => {
  const wall =
    "A detailed tool for dynamic and reflective problem-solving through thoughts. " +
    "This tool helps analyze problems through a flexible thinking process that can adapt and evolve. " +
    "Each thought can build on, question, or revise previous insights as understanding deepens.";
  assert.equal(
    summarizeToolGist(wall),
    "A detailed tool for dynamic and reflective problem-solving through thoughts.",
  );
});

test("summarizeToolGist: short single-sentence descriptions pass through", () => {
  assert.equal(
    summarizeToolGist("Create or overwrite a markdown note."),
    "Create or overwrite a markdown note.",
  );
  // No trailing period, under the cap → returned verbatim.
  assert.equal(
    summarizeToolGist("List all markdown notes in the vault"),
    "List all markdown notes in the vault",
  );
});

test("summarizeToolGist: run-on with no period cuts at the last soft break before the cap", () => {
  const runOn =
    "Discover all tables in a Google Spreadsheet by analyzing sheet structure, " +
    "detecting data patterns, finding header rows, data boundaries, and table structures " +
    "across the entire workbook without any delimiter or separator hints provided up front";
  const out = summarizeToolGist(runOn);
  assert.ok(out && out.endsWith("…"), "should be ellipsized");
  assert.ok(out!.length <= 181, `should respect the cap, got ${out!.length}`);
  assertCutsOnBoundary(out!, runOn);
});

test("summarizeToolGist: hard caps a run-on with no punctuation at a word boundary", () => {
  const noPunct = "word ".repeat(60).trim(); // 300 chars, no punctuation
  const out = summarizeToolGist(noPunct);
  assert.ok(out && out.endsWith("…"));
  assert.ok(out!.length <= 181);
  assertCutsOnBoundary(out!, noPunct);
});

// Verifies the gist (minus the trailing ellipsis) is a clean prefix of the
// original and stops at a word boundary — i.e. the next character in the source
// is whitespace/punctuation/end, never a continuation of the same word.
function assertCutsOnBoundary(gist: string, original: string) {
  const normalized = original.replace(/\s+/g, " ").trim();
  const core = gist.replace(/…$/, "").trim();
  assert.ok(normalized.startsWith(core), `gist should be a prefix: ${gist}`);
  const nextChar = normalized.charAt(core.length);
  assert.ok(
    nextChar === "" || /\W/.test(nextChar),
    `should cut on a boundary, next char was "${nextChar}": ${gist}`,
  );
}

test("summarizeToolGist: empty or missing input returns null", () => {
  assert.equal(summarizeToolGist(null), null);
  assert.equal(summarizeToolGist(undefined), null);
  assert.equal(summarizeToolGist("   "), null);
});
