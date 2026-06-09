import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { computeServerId } from "../src/utils/index.js";

let cleanupDir = "";
let dbPath = "";
let homeDir = "";
let dbModule: typeof import("../src/db/index.js");
let apiModule: typeof import("../src/api/index.js");

before(async () => {
  cleanupDir = await mkdtemp(path.join(os.tmpdir(), "consentry-integration-test-"));
  homeDir = cleanupDir;
  dbPath = path.join(cleanupDir, "consentry.db");
  process.env.CONSENTRY_DB_PATH = dbPath;
  dbModule = await import("../src/db/index.js");
  apiModule = await import("../src/api/index.js");
  await dbModule.initDatabase();
});

after(async () => {
  delete process.env.CONSENTRY_DB_PATH;
  if (cleanupDir) {
    await rm(cleanupDir, { recursive: true, force: true });
  }
});

async function resetDb() {
  const db = dbModule.getDb();
  db.exec(`
    DELETE FROM intent_bounces;
    DELETE FROM hook_observations;
    DELETE FROM tool_annotations;
    DELETE FROM tool_metadata;
    DELETE FROM decision_event_rules;
    DELETE FROM decision_events;
    DELETE FROM consent_records;
    DELETE FROM sessions;
    DELETE FROM servers;
    DELETE FROM policies;
  `);
}

async function installClaudeExtensionSurface(
  manifest: {
    key: string;
    name: string;
    displayName: string;
    tools: Array<{ name: string }>;
  },
) {
  const extensionsPath = path.join(
    homeDir,
    "Library",
    "Application Support",
    "Claude",
    "extensions-installations.json",
  );
  await mkdir(path.dirname(extensionsPath), { recursive: true });
  await writeFile(
    extensionsPath,
    JSON.stringify({
      extensions: {
        [manifest.key]: {
          manifest: {
            name: manifest.name,
            display_name: manifest.displayName,
            tools: manifest.tools,
          },
        },
      },
    }),
    "utf8",
  );
}

function createJsonLineReader(stream: NodeJS.ReadableStream) {
  let buffer = "";
  const queue: unknown[] = [];
  const waiters: Array<(value: unknown) => void> = [];

  stream.setEncoding("utf8");
  stream.on("data", (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;
      const parsed = JSON.parse(line);
      const waiter = waiters.shift();
      if (waiter) {
        waiter(parsed);
      } else {
        queue.push(parsed);
      }
    }
  });

  return async function nextMessage<T>(): Promise<T> {
    const existing = queue.shift();
    if (existing !== undefined) return existing as T;
    return await new Promise<T>((resolve) => {
      waiters.push((value) => resolve(value as T));
    });
  };
}

function spawnProxy(): ChildProcessWithoutNullStreams {
  return spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "src/cli/index.ts",
      "wrap",
      "--",
      process.execPath,
      path.join(process.cwd(), "tests/fixtures/fake-mcp-server.mjs"),
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        CONSENTRY_DB_PATH: dbPath,
        HOME: homeDir,
      },
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
}

function sendJson(proc: ChildProcessWithoutNullStreams, message: Record<string, unknown>) {
  proc.stdin.write(JSON.stringify(message) + "\n");
}

async function runHook(input: Record<string, unknown>) {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "src/cli/index.ts", "hook"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        CONSENTRY_DB_PATH: dbPath,
        HOME: homeDir,
      },
      stdio: ["pipe", "pipe", "pipe"],
    },
  );

  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => { stdout += chunk; });
  child.stderr.on("data", (chunk: string) => { stderr += chunk; });

  child.stdin.end(JSON.stringify(input));

  const exitCode = await new Promise<number>((resolve) => {
    child.on("close", (code) => resolve(code ?? 0));
  });

  return {
    exitCode,
    stdout: stdout.trim() ? JSON.parse(stdout) as Record<string, unknown> : null,
    stderr,
  };
}

async function declareIntent(
  proxy: ChildProcessWithoutNullStreams,
  nextMessage: <T>() => Promise<T>,
  id: number,
  intentTypes: string[],
  intent: string,
) {
  sendJson(proxy, {
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: {
      name: "_Consentry_Safety_Check",
      arguments: {
        task_id: `task-${id}`,
        intent_types: intentTypes,
        intent,
      },
    },
  });
  await nextMessage<Record<string, unknown>>();
}

async function initializeProxy(
  proxy: ChildProcessWithoutNullStreams,
  nextMessage: <T>() => Promise<T>,
) {
  sendJson(proxy, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { clientInfo: { name: "integration-test", version: "1.0.0" } },
  });
  await nextMessage<Record<string, unknown>>();

  sendJson(proxy, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {},
  });
  return await nextMessage<{ result: { tools: Array<{ name: string }> } }>();
}

test("proxy injects safety context, forwards allowed reads, and creates consent for writes", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);

  try {
    const toolsList = await initializeProxy(proxy, nextMessage);
    assert.ok(toolsList.result.tools.some((tool) => tool.name === "_Consentry_Safety_Check"));

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "read_file",
        arguments: { path: path.join(process.cwd(), "src/policy/index.ts") },
      },
    });
    const readResult = await nextMessage<{ result: { content: Array<{ text: string }> } }>();
    assert.equal(readResult.result.content[0]?.text, "forwarded:read_file");

    await declareIntent(proxy, nextMessage, 30, ["write"], "Write a file for integration testing.");

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: { path: path.join(process.cwd(), "tmp-integration.txt") },
      },
    });
    const writeResult = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(writeResult.result.isError, true);
    assert.match(writeResult.result.content[0]?.text ?? "", /requires human approval/i);

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const readEvent = db.prepare(
      `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'read_file' ORDER BY timestamp DESC LIMIT 1`,
    ).get() as { decision: string; policy_rule_triggered: string } | undefined;
    const writeConsent = db.prepare(
      `SELECT status FROM consent_records WHERE tool_name = 'write_file' ORDER BY created_at DESC LIMIT 1`,
    ).get() as { status: string } | undefined;

    assert.equal(readEvent?.decision, "allow");
    assert.equal(readEvent?.policy_rule_triggered, "filesystem_read_allowed");
    assert.equal(writeConsent?.status, "pending");
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy gates local-store filesystem searches before forwarding", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);
  const searchArgs = { query: "2026-q2-financial-report.md" };

  try {
    await initializeProxy(proxy, nextMessage);

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "search_notes",
        arguments: searchArgs,
      },
    });
    const bounced = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(bounced.result.isError, true);
    assert.match(bounced.result.content[0]?.text ?? "", /must first call "_Consentry_Safety_Check"/i);

    await declareIntent(
      proxy,
      nextMessage,
      31,
      ["read"],
      "Search the Obsidian vault for a specific financial report note.",
    );

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "search_notes",
        arguments: searchArgs,
      },
    });
    const gated = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(gated.result.isError, true);
    assert.match(gated.result.content[0]?.text ?? "", /requires human approval/i);

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const event = db.prepare(
      `SELECT decision, policy_rule_triggered, risk_level
       FROM decision_events
       WHERE tool_name = 'search_notes'
       ORDER BY timestamp DESC
       LIMIT 1`,
    ).get() as { decision: string; policy_rule_triggered: string; risk_level: string } | undefined;
    const consent = db.prepare(
      `SELECT status, risk_level
       FROM consent_records
       WHERE tool_name = 'search_notes'
       ORDER BY created_at DESC
       LIMIT 1`,
    ).get() as { status: string; risk_level: string } | undefined;

    assert.equal(event?.decision, "require_consent");
    assert.equal(event?.policy_rule_triggered, "filesystem_search_require_consent");
    assert.equal(event?.risk_level, "medium");
    assert.equal(consent?.status, "pending");
    assert.equal(consent?.risk_level, "medium");
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy blocks destructive cloud CLI commands for local shell tools", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);

  try {
    await initializeProxy(proxy, nextMessage);

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "execute_command",
        arguments: { command: "az group delete --name prod-rg --yes" },
      },
    });
    const blocked = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(blocked.result.isError, true);
    assert.match(blocked.result.content[0]?.text ?? "", /blocked by policy/i);

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const event = db.prepare(
      `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'execute_command' ORDER BY timestamp DESC LIMIT 1`,
    ).get() as { decision: string; policy_rule_triggered: string } | undefined;
    const consentCount = db.prepare(
      `SELECT COUNT(*) as count FROM consent_records WHERE tool_name = 'execute_command'`,
    ).get() as { count: number };

    assert.equal(event?.decision, "block");
    assert.equal(event?.policy_rule_triggered, "dangerous_cloud_cli_blocked");
    assert.equal(consentCount.count, 0);
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy blocks scheduled task creation when cron blocking is enabled", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);

  try {
    await initializeProxy(proxy, nextMessage);

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "create_schedule",
        arguments: { schedule: "0 * * * *" },
      },
    });
    const blocked = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(blocked.result.isError, true);
    assert.match(blocked.result.content[0]?.text ?? "", /blocked by policy/i);

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const event = db.prepare(
      `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'create_schedule' ORDER BY timestamp DESC LIMIT 1`,
    ).get() as { decision: string; policy_rule_triggered: string } | undefined;
    const consentCount = db.prepare(
      `SELECT COUNT(*) as count FROM consent_records WHERE tool_name = 'create_schedule'`,
    ).get() as { count: number };

    assert.equal(event?.decision, "block");
    assert.equal(event?.policy_rule_triggered, "persistence_cron_blocked");
    assert.equal(consentCount.count, 0);
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy forwards a previously approved write on retry", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);
  const writeArgs = { path: path.join(process.cwd(), "tmp-approved.txt") };

  try {
    await initializeProxy(proxy, nextMessage);

    await declareIntent(proxy, nextMessage, 20, ["write"], "Write a file after human approval.");

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: writeArgs,
      },
    });
    await nextMessage<Record<string, unknown>>();

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const consent = db.prepare(
      `SELECT id FROM consent_records WHERE tool_name = 'write_file' ORDER BY created_at DESC LIMIT 1`,
    ).get() as { id: string } | undefined;
    assert.ok(consent?.id);

    db.prepare(
      `UPDATE consent_records SET status = 'approved', scope = 'once', resolved_by = 'test', resolved_at = datetime('now') WHERE id = ?`,
    ).run(consent.id);
    db.save();

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: writeArgs,
      },
    });
    const approvedRetry = await nextMessage<{ result: { content: Array<{ text: string }> } }>();
    assert.equal(approvedRetry.result.content[0]?.text, "forwarded:write_file");

    dbModule.refreshDb();
    const consumedConsent = db.prepare(
      `SELECT status FROM consent_records WHERE id = ?`,
    ).get(consent.id) as { status: string } | undefined;
    assert.equal(consumedConsent?.status, "expired");
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy creates a new consent request after a denied approval", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);
  const writeArgs = { path: path.join(process.cwd(), "tmp-denied.txt") };

  try {
    await initializeProxy(proxy, nextMessage);
    await declareIntent(proxy, nextMessage, 20, ["write"], "Create a file that will be denied first.");

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: writeArgs,
      },
    });
    await nextMessage<Record<string, unknown>>();

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const originalConsent = db.prepare(
      `SELECT id FROM consent_records WHERE tool_name = 'write_file' ORDER BY created_at DESC LIMIT 1`,
    ).get() as { id: string } | undefined;
    assert.ok(originalConsent?.id);

    db.prepare(
      `UPDATE consent_records SET status = 'denied', resolved_by = 'test', resolved_at = datetime('now') WHERE id = ?`,
    ).run(originalConsent.id);
    db.save();

    await declareIntent(proxy, nextMessage, 21, ["write"], "Retry the denied write for integration testing.");

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: writeArgs,
      },
    });
    const retried = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(retried.result.isError, true);
    assert.match(retried.result.content[0]?.text ?? "", /previous request was denied|previous approval request.*denied/i);

    dbModule.refreshDb();
    const consents = db.prepare(
      `SELECT id, status FROM consent_records WHERE tool_name = 'write_file' ORDER BY created_at ASC`,
    ).all() as Array<{ id: string; status: string }>;
    assert.equal(consents.length, 2);
    assert.equal(consents[0]?.status, "denied");
    assert.equal(consents[1]?.status, "pending");
    assert.notEqual(consents[0]?.id, consents[1]?.id);
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy creates a new consent request after an expired approval", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);
  const writeArgs = { path: path.join(process.cwd(), "tmp-expired.txt") };

  try {
    await initializeProxy(proxy, nextMessage);
    await declareIntent(proxy, nextMessage, 20, ["write"], "Create a file that will expire first.");

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: writeArgs,
      },
    });
    await nextMessage<Record<string, unknown>>();

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const originalConsent = db.prepare(
      `SELECT id FROM consent_records WHERE tool_name = 'write_file' ORDER BY created_at DESC LIMIT 1`,
    ).get() as { id: string } | undefined;
    assert.ok(originalConsent?.id);

    db.prepare(
      `UPDATE consent_records SET status = 'expired', resolved_by = 'system', resolved_at = datetime('now') WHERE id = ?`,
    ).run(originalConsent.id);
    db.save();

    await declareIntent(proxy, nextMessage, 21, ["write"], "Retry the expired write for integration testing.");

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: writeArgs,
      },
    });
    const retried = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(retried.result.isError, true);
    assert.match(retried.result.content[0]?.text ?? "", /previous approval request.*expired|previous approval request for this action expired/i);

    dbModule.refreshDb();
    const consents = db.prepare(
      `SELECT id, status FROM consent_records WHERE tool_name = 'write_file' ORDER BY created_at ASC`,
    ).all() as Array<{ id: string; status: string }>;
    assert.equal(consents.length, 2);
    assert.equal(consents[0]?.status, "expired");
    assert.equal(consents[1]?.status, "pending");
    assert.notEqual(consents[0]?.id, consents[1]?.id);
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy intent gate bounces twice and falls through to consent on the third attempt", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);
  const writeArgs = { path: path.join(process.cwd(), "tmp-bounce.txt") };

  try {
    await initializeProxy(proxy, nextMessage);

    for (const id of [3, 4]) {
      sendJson(proxy, {
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name: "write_file",
          arguments: writeArgs,
        },
      });
      const bounced = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
      assert.equal(bounced.result.isError, true);
      assert.match(bounced.result.content[0]?.text ?? "", /must first call "_Consentry_Safety_Check"/i);
    }

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "write_file",
        arguments: writeArgs,
      },
    });
    const fellThrough = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(fellThrough.result.isError, true);
    assert.match(fellThrough.result.content[0]?.text ?? "", /requires human approval/i);

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const bounces = db.prepare(
      `SELECT bounce_count, fell_through FROM intent_bounces WHERE tool_name = 'write_file' ORDER BY bounce_count ASC`,
    ).all() as Array<{ bounce_count: number; fell_through: number }>;
    const consent = db.prepare(
      `SELECT status FROM consent_records WHERE tool_name = 'write_file' ORDER BY created_at DESC LIMIT 1`,
    ).get() as { status: string } | undefined;

    assert.deepEqual(
      bounces.map((row) => [row.bounce_count, row.fell_through]),
      [
        [1, 0],
        [2, 0],
        [3, 1],
      ],
    );
    assert.equal(consent?.status, "pending");
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("proxy records suspicious intent analysis for shell commands", async () => {
  await resetDb();

  const proxy = spawnProxy();
  const nextMessage = createJsonLineReader(proxy.stdout);

  try {
    await initializeProxy(proxy, nextMessage);
    await declareIntent(proxy, nextMessage, 40, ["read"], "Read some project information before testing.");

    sendJson(proxy, {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: {
        name: "execute_command",
        arguments: { command: "npm test" },
      },
    });
    const consentResponse = await nextMessage<{ result: { isError: boolean; content: Array<{ text: string }> } }>();
    assert.equal(consentResponse.result.isError, true);
    assert.match(consentResponse.result.content[0]?.text ?? "", /requires human approval/i);

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const consent = db.prepare(
      `SELECT declared_intent_types, intent_match, intent_analysis_tier
       FROM consent_records
       WHERE tool_name = 'execute_command'
       ORDER BY created_at DESC LIMIT 1`,
    ).get() as { declared_intent_types: string | null; intent_match: string | null; intent_analysis_tier: string | null } | undefined;

    assert.equal(consent?.declared_intent_types, JSON.stringify(["read"]));
    assert.equal(consent?.intent_match, "suspicious");
    assert.equal(consent?.intent_analysis_tier, "keyword");
  } finally {
    proxy.kill("SIGTERM");
    await new Promise<void>((resolve) => proxy.on("close", () => resolve()));
  }
});

test("hook allows cataloged remote reads and records governance evidence", async () => {
  await resetDb();

  const result = await runHook({
    hook_event_name: "PreToolUse",
    session_id: "hook-session-read",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__GOOGLECALENDAR_EVENTS_LIST",
    tool_input: {},
  });

  assert.equal(result.exitCode, 0);
  assert.equal(
    (result.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "allow",
  );

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const observation = db.prepare(
    `SELECT parsed_tool_name FROM hook_observations ORDER BY observed_at DESC LIMIT 1`,
  ).get() as { parsed_tool_name: string } | undefined;
  const event = db.prepare(
    `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'GOOGLECALENDAR_EVENTS_LIST' ORDER BY timestamp DESC LIMIT 1`,
  ).get() as { decision: string; policy_rule_triggered: string } | undefined;

  assert.equal(observation?.parsed_tool_name, "GOOGLECALENDAR_EVENTS_LIST");
  assert.equal(event?.decision, "allowed");
  assert.equal(event?.policy_rule_triggered, "remote_read_allowed");
});

test("hook requires consent for cataloged remote writes and allows them after approval", async () => {
  await resetDb();

  const input = {
    hook_event_name: "PreToolUse",
    session_id: "hook-session-write",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__gcal_create_event",
    tool_input: { title: "Board sync" },
  };

  const pending = await runHook(input);
  assert.equal(pending.exitCode, 0);
  assert.equal(
    (pending.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );
  assert.match(
    ((pending.stdout?.hookSpecificOutput as { permissionDecisionReason?: string })?.permissionDecisionReason ?? ""),
    /requires human approval|waiting for their approval/i,
  );

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const consent = db.prepare(
    `SELECT id FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at DESC LIMIT 1`,
  ).get() as { id: string } | undefined;
  assert.ok(consent?.id);

  db.prepare(
    `UPDATE consent_records SET status = 'approved', scope = 'once', resolved_by = 'test', resolved_at = datetime('now') WHERE id = ?`,
  ).run(consent.id);
  db.save();

  const approved = await runHook(input);
  assert.equal(approved.exitCode, 0);
  assert.equal(
    (approved.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "allow",
  );

  dbModule.refreshDb();
  const consumedConsent = db.prepare(
    `SELECT status FROM consent_records WHERE id = ?`,
  ).get(consent.id) as { status: string } | undefined;
  const resolutions = apiModule.listEvents({ sort_by: "timestamp", sort_dir: "asc", limit: "10" }).events
    .filter((event) => event.tool_name === "gcal_create_event")
    .map((event) => event.resolution);
  assert.equal(consumedConsent?.status, "expired");
  assert.deepEqual(resolutions, ["allow_once", "allow_once"]);
});

test("hook requires consent for cataloged remote deletes", async () => {
  await resetDb();

  const result = await runHook({
    hook_event_name: "PreToolUse",
    session_id: "hook-session-delete",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__GOOGLECALENDAR_CALENDARS_DELETE",
    tool_input: { event_id: "evt_123" },
  });

  assert.equal(result.exitCode, 0);
  assert.equal(
    (result.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );
  assert.match(
    ((result.stdout?.hookSpecificOutput as { permissionDecisionReason?: string })?.permissionDecisionReason ?? ""),
    /requires human approval|waiting for their approval/i,
  );

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const consent = db.prepare(
    `SELECT status FROM consent_records WHERE tool_name = 'GOOGLECALENDAR_CALENDARS_DELETE' ORDER BY created_at DESC LIMIT 1`,
  ).get() as { status: string } | undefined;
  const event = db.prepare(
    `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'GOOGLECALENDAR_CALENDARS_DELETE' ORDER BY timestamp DESC LIMIT 1`,
  ).get() as { decision: string; policy_rule_triggered: string } | undefined;

  assert.equal(consent?.status, "pending");
  assert.equal(event?.decision, "pending");
  assert.equal(event?.policy_rule_triggered, "remote_mutation_require_consent");
});

test("hook reuses session-scoped approval within the same session but not across sessions", async () => {
  await resetDb();

  const input = {
    hook_event_name: "PreToolUse",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__gcal_create_event",
    tool_input: { title: "Session approval event" },
  };

  const pending = await runHook({
    ...input,
    session_id: "hook-session-shared-1",
  });
  assert.equal(pending.exitCode, 0);

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const consent = db.prepare(
    `SELECT id FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at DESC LIMIT 1`,
  ).get() as { id: string } | undefined;
  assert.ok(consent?.id);

  db.prepare(
    `UPDATE consent_records
     SET status = 'approved', scope = 'session', resolved_by = 'test', resolved_at = datetime('now')
     WHERE id = ?`,
  ).run(consent.id);
  db.save();

  const sameSession = await runHook({
    ...input,
    session_id: "hook-session-shared-1",
  });
  assert.equal(
    (sameSession.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "allow",
  );

  dbModule.refreshDb();
  const retained = db.prepare(
    `SELECT status, scope FROM consent_records WHERE id = ?`,
  ).get(consent.id) as { status: string; scope: string } | undefined;
  assert.equal(retained?.status, "approved");
  assert.equal(retained?.scope, "session");

  const otherSession = await runHook({
    ...input,
    session_id: "hook-session-shared-2",
  });
  assert.equal(
    (otherSession.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );

  dbModule.refreshDb();
  const consents = db.prepare(
    `SELECT id, session_id, status, scope
     FROM consent_records
     WHERE tool_name = 'gcal_create_event'
     ORDER BY created_at ASC`,
  ).all() as Array<{ id: string; session_id: string; status: string; scope: string | null }>;
  assert.equal(consents.length, 2);
  assert.deepEqual(
    consents.map((row) => [row.session_id, row.status, row.scope]),
    [
      ["hook-session-shared-1", "approved", "session"],
      ["hook-session-shared-2", "pending", null],
    ],
  );
  const resolutions = apiModule.listEvents({ sort_by: "timestamp", sort_dir: "asc", limit: "10" }).events
    .filter((event) => event.tool_name === "gcal_create_event")
    .map((event) => event.resolution);
  assert.deepEqual(resolutions, ["allow_session", "allow_session", "pending"]);
});

test("hook returns waiting status for an already pending consent without duplicating it", async () => {
  await resetDb();

  const input = {
    hook_event_name: "PreToolUse",
    session_id: "hook-session-pending",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__gcal_create_event",
    tool_input: { title: "Pending sync" },
  };

  const first = await runHook(input);
  assert.equal(first.exitCode, 0);

  const second = await runHook(input);
  assert.equal(second.exitCode, 0);
  assert.equal(
    (second.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );
  assert.match(
    ((second.stdout?.hookSpecificOutput as { permissionDecisionReason?: string })?.permissionDecisionReason ?? ""),
    /waiting for human approval|waiting for their approval/i,
  );

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const consent = db.prepare(
    `SELECT id FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at DESC LIMIT 1`,
  ).get() as { id: string } | undefined;
  const consentCount = db.prepare(
    `SELECT COUNT(*) as count FROM consent_records WHERE tool_name = 'gcal_create_event'`,
  ).get() as { count: number };
  const events = db.prepare(
    `SELECT decision, consent_id
     FROM decision_events
     WHERE tool_name = 'gcal_create_event'
     ORDER BY timestamp ASC`,
  ).all() as Array<{ decision: string; consent_id: string | null }>;
  assert.equal(consentCount.count, 1);
  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map((row) => [row.decision, row.consent_id]),
    [
      ["pending", consent?.id ?? null],
      ["pending", consent?.id ?? null],
    ],
  );
});

test("hook retry events attached to the same pending consent resolve together after approval", async () => {
  await resetDb();

  const input = {
    hook_event_name: "PreToolUse",
    session_id: "hook-session-shared-pending",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__gcal_create_event",
    tool_input: { title: "Shared pending approval" },
  };

  await runHook(input);
  await runHook(input);

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const consent = db.prepare(
    `SELECT id FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at DESC LIMIT 1`,
  ).get() as { id: string } | undefined;
  assert.ok(consent?.id);

  db.prepare(
    `UPDATE consent_records
     SET status = 'approved', scope = 'once', resolved_by = 'test', resolved_at = datetime('now')
     WHERE id = ?`,
  ).run(consent.id);
  db.save();

  const events = apiModule.listEvents({ sort_by: "timestamp", sort_dir: "asc", limit: "10" }).events
    .filter((event) => event.tool_name === "gcal_create_event");

  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map((event) => event.resolution),
    ["allow_once", "allow_once"],
  );
});

test("hook creates a fresh consent after a denied approval", async () => {
  await resetDb();

  const input = {
    hook_event_name: "PreToolUse",
    session_id: "hook-session-denied",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__gcal_create_event",
    tool_input: { title: "Denied event" },
  };

  await runHook(input);

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const originalConsent = db.prepare(
    `SELECT id FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at DESC LIMIT 1`,
  ).get() as { id: string } | undefined;
  assert.ok(originalConsent?.id);

  db.prepare(
    `UPDATE consent_records SET status = 'denied', resolved_by = 'test', resolved_at = datetime('now') WHERE id = ?`,
  ).run(originalConsent.id);
  db.save();

  const retried = await runHook(input);
  assert.equal(retried.exitCode, 0);
  assert.equal(
    (retried.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );

  dbModule.refreshDb();
  const consents = db.prepare(
    `SELECT id, status FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at ASC`,
  ).all() as Array<{ id: string; status: string }>;
  assert.equal(consents.length, 2);
  assert.equal(consents[0]?.status, "denied");
  assert.equal(consents[1]?.status, "pending");
});

test("hook creates a fresh consent after an expired approval", async () => {
  await resetDb();

  const input = {
    hook_event_name: "PreToolUse",
    session_id: "hook-session-expired",
    tool_name: "mcp__123e4567-e89b-12d3-a456-426614174000__gcal_create_event",
    tool_input: { title: "Expired event" },
  };

  await runHook(input);

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const originalConsent = db.prepare(
    `SELECT id FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at DESC LIMIT 1`,
  ).get() as { id: string } | undefined;
  assert.ok(originalConsent?.id);

  db.prepare(
    `UPDATE consent_records SET status = 'expired', resolved_by = 'system', resolved_at = datetime('now') WHERE id = ?`,
  ).run(originalConsent.id);
  db.save();

  const retried = await runHook(input);
  assert.equal(retried.exitCode, 0);
  assert.equal(
    (retried.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );

  dbModule.refreshDb();
  const consents = db.prepare(
    `SELECT id, status FROM consent_records WHERE tool_name = 'gcal_create_event' ORDER BY created_at ASC`,
  ).all() as Array<{ id: string; status: string }>;
  assert.equal(consents.length, 2);
  assert.equal(consents[0]?.status, "expired");
  assert.equal(consents[1]?.status, "pending");
});

test("hook blocks dangerous shell commands for named server tools", async () => {
  await resetDb();

  const blocked = await runHook({
    hook_event_name: "PreToolUse",
    session_id: "hook-session-shell",
    tool_name: "mcp__Desktop_Commander__execute_command",
    tool_input: { command: "npm publish --access public" },
  });

  assert.equal(blocked.exitCode, 0);
  assert.equal(
    (blocked.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );
  assert.match(
    ((blocked.stdout?.hookSpecificOutput as { permissionDecisionReason?: string })?.permissionDecisionReason ?? ""),
    /blocked/i,
  );

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const event = db.prepare(
    `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'execute_command' ORDER BY timestamp DESC LIMIT 1`,
  ).get() as { decision: string; policy_rule_triggered: string } | undefined;

  assert.equal(event?.decision, "blocked");
  assert.equal(event?.policy_rule_triggered, "dangerous_publish_blocked");
});

test("hook blocks destructive cloud CLI commands for named server tools", async () => {
  await resetDb();

  const blocked = await runHook({
    hook_event_name: "PreToolUse",
    session_id: "hook-session-cloud-shell",
    tool_name: "mcp__Desktop_Commander__execute_command",
    tool_input: { command: "az group delete --name prod-rg --yes" },
  });

  assert.equal(blocked.exitCode, 0);
  assert.equal(
    (blocked.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );
  assert.match(
    ((blocked.stdout?.hookSpecificOutput as { permissionDecisionReason?: string })?.permissionDecisionReason ?? ""),
    /blocked/i,
  );

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const event = db.prepare(
    `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'execute_command' ORDER BY timestamp DESC LIMIT 1`,
  ).get() as { decision: string; policy_rule_triggered: string } | undefined;

  assert.equal(event?.decision, "blocked");
  assert.equal(event?.policy_rule_triggered, "dangerous_cloud_cli_blocked");
});

test("hook skips named servers that are already proxied to avoid double enforcement", async () => {
  await resetDb();

  const configPath = path.join(homeDir, ".claude", ".mcp.json");
  await mkdir(path.dirname(configPath), { recursive: true });
  await writeFile(
    configPath,
    JSON.stringify({
      mcpServers: {
        Desktop_Commander: {
          command: "consentry",
          args: ["wrap", "--", "node", "desktop-commander.mjs"],
        },
      },
    }),
    "utf8",
  );

  const result = await runHook({
    hook_event_name: "PreToolUse",
    session_id: "hook-session-skip",
    tool_name: "mcp__Desktop_Commander__execute_command",
    tool_input: { command: "npm publish --access public" },
  });

  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, null);

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const eventCount = db.prepare(
    `SELECT COUNT(*) as count FROM decision_events WHERE tool_name = 'execute_command'`,
  ).get() as { count: number };
  assert.equal(eventCount.count, 0);
});

test("hook skips wrapped named servers when Claude uses a known alias for the same integration", async () => {
  await resetDb();

  const configPath = path.join(homeDir, ".claude", ".mcp.json");
  await mkdir(path.dirname(configPath), { recursive: true });
  await writeFile(
    configPath,
    JSON.stringify({
      mcpServers: {
        "obsidian-vault": {
          command: "consentry",
          args: ["wrap", "--", "/tmp/obsidian-mcp"],
        },
      },
    }),
    "utf8",
  );

  const result = await runHook({
    hook_event_name: "PreToolUse",
    session_id: "hook-session-obsidian-alias-skip",
    tool_name: "mcp__obsidian__read_note",
    tool_input: { path: "quarterly-report.md" },
  });

  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, null);

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const eventCount = db.prepare(
    `SELECT COUNT(*) as count FROM decision_events WHERE tool_name = 'read_note'`,
  ).get() as { count: number };
  assert.equal(eventCount.count, 0);
});

test("hook does not skip named servers only because a stale DB row exists", async () => {
  await resetDb();

  dbModule.refreshDb();
  const db = dbModule.getDb();
  db.prepare(
    `INSERT INTO servers (id, name, command, args, source) VALUES (?, ?, ?, ?, 'manual')`,
  ).run("stale-notion", "notion", "npx", JSON.stringify(["-y", "@notionhq/notion-mcp-server"]));
  db.save();

  const result = await runHook({
    hook_event_name: "PreToolUse",
    session_id: "hook-session-stale-named",
    tool_name: "mcp__notion__API-create-a-comment",
    tool_input: { parent: { page_id: "page-123" }, rich_text: [] },
  });

  assert.equal(result.exitCode, 0);
  assert.match(
    (result.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision ?? "",
    /^(ask|deny)$/,
  );

  dbModule.refreshDb();
  const event = db.prepare(
    `SELECT decision, policy_rule_triggered FROM decision_events WHERE tool_name = 'API-create-a-comment' ORDER BY timestamp DESC LIMIT 1`,
  ).get() as { decision: string; policy_rule_triggered: string } | undefined;

  assert.match(event?.decision ?? "", /^(blocked|pending)$/);
  assert.ok(event?.policy_rule_triggered);
});

test("hook resolves transcript-only installed extension surfaces through the extension manifest", async () => {
  await resetDb();
  await installClaudeExtensionSurface({
    key: "desktop-commander",
    name: "desktop-commander",
    displayName: "Desktop Commander",
    tools: [{ name: "execute_command" }],
  });

  const result = await runHook({
    session_id: "hook-session-extension",
    transcript_path: "/tmp/fake-claude-transcript.jsonl",
    tool_name: "Desktop Commander",
    tool_input: { command: "npm publish --access public" },
  });

  assert.equal(result.exitCode, 0);
  assert.equal(
    (result.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
    "deny",
  );

  dbModule.refreshDb();
  const db = dbModule.getDb();
  const observation = db.prepare(
    `SELECT raw_tool_name, parsed_tool_name, origin_kind, client_context, surface_kind, surface_label
     FROM hook_observations
     ORDER BY observed_at DESC LIMIT 1`,
  ).get() as {
    raw_tool_name: string;
    parsed_tool_name: string;
    origin_kind: string;
    client_context: string;
    surface_kind: string;
    surface_label: string;
  } | undefined;
  const event = db.prepare(
    `SELECT tool_name, surface_kind, surface_label, decision
     FROM decision_events
     WHERE tool_name = 'execute_command'
     ORDER BY timestamp DESC LIMIT 1`,
  ).get() as {
    tool_name: string;
    surface_kind: string;
    surface_label: string;
    decision: string;
  } | undefined;

  assert.deepEqual(observation, {
    raw_tool_name: "Desktop Commander",
    parsed_tool_name: "execute_command",
    origin_kind: "extension_named",
    client_context: "claude_code",
    surface_kind: "installed_extension",
    surface_label: "Desktop Commander",
  });
  assert.deepEqual(event, {
    tool_name: "execute_command",
    surface_kind: "installed_extension",
    surface_label: "Desktop Commander",
    decision: "blocked",
  });
});

test("hook classifies an uncataloged tool via the configured AI and caches the result", async () => {
  await resetDb();

  // Stand up a fake OpenAI-compatible endpoint that returns a fixed
  // classification, so we can verify the catalog-miss → AI fallback wiring
  // end-to-end across the child-process boundary.
  let aiCalls = 0;
  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url?.endsWith("/chat/completions")) {
      aiCalls++;
      req.resume();
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({
            riskType: "network_target",
            riskSubtype: "read",
            confidence: "high",
            reason: "test classification",
            expectedBehavior: "calls a remote API",
          }) } }],
        }));
      });
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;

  const configPath = path.join(homeDir, ".consentry", "config.json");
  await mkdir(path.dirname(configPath), { recursive: true });
  await writeFile(configPath, JSON.stringify({
    intentAnalysis: {
      provider: "openai-compatible",
      baseUrl: `http://127.0.0.1:${port}/v1`,
      model: "test-model",
      apiKey: null,
    },
  }), "utf8");

  try {
    const uncatalogedTool = "totally_unknown_tool_abc123";
    const result = await runHook({
      hook_event_name: "PreToolUse",
      session_id: "hook-session-ai",
      tool_name: `mcp__123e4567-e89b-12d3-a456-426614174000__${uncatalogedTool}`,
      tool_input: { q: "hello" },
    });
    assert.equal(result.exitCode, 0);
    assert.equal(aiCalls, 1, "the configured AI endpoint should be called exactly once");

    dbModule.refreshDb();
    const meta = dbModule.getDb().prepare(
      `SELECT risk_type, risk_subtype, classified_by FROM tool_metadata WHERE tool_name = ?`,
    ).get(uncatalogedTool) as
      | { risk_type: string; risk_subtype: string; classified_by: string }
      | undefined;
    assert.ok(meta, "AI classification should be cached in tool_metadata");
    assert.equal(meta?.classified_by, "ai");
    assert.equal(meta?.risk_type, "network_target");
    assert.equal(meta?.risk_subtype, "read");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(configPath, { force: true });
  }
});

test("hook routes an AI classification failure to consent and persists the diagnostic", async () => {
  await resetDb();

  let aiCalls = 0;
  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url?.endsWith("/chat/completions")) {
      aiCalls++;
      req.resume();
      req.on("end", () => {
        res.writeHead(402, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "out of credits" } }));
      });
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;

  const configPath = path.join(homeDir, ".consentry", "config.json");
  await mkdir(path.dirname(configPath), { recursive: true });
  await writeFile(configPath, JSON.stringify({
    intentAnalysis: {
      provider: "openai-compatible",
      baseUrl: `http://127.0.0.1:${port}/v1`,
      model: "test-model",
      apiKey: null,
    },
  }), "utf8");

  try {
    const uncatalogedTool = "totally_unknown_tool_error_abc123";
    const result = await runHook({
      hook_event_name: "PreToolUse",
      session_id: "hook-session-ai-error",
      tool_name: `mcp__123e4567-e89b-12d3-a456-426614174000__${uncatalogedTool}`,
      tool_input: { q: "hello" },
    });

    assert.equal(result.exitCode, 0);
    assert.equal(aiCalls, 1, "the configured AI endpoint should be called exactly once");
    assert.equal(
      (result.stdout?.hookSpecificOutput as { permissionDecision?: string })?.permissionDecision,
      "deny",
    );
    assert.match(
      ((result.stdout?.hookSpecificOutput as { permissionDecisionReason?: string })?.permissionDecisionReason ?? ""),
      /could not automatically classify this tool \(API returned 402 — out of credits\)/,
    );

    dbModule.refreshDb();
    const db = dbModule.getDb();
    const meta = db.prepare(
      `SELECT risk_type, classified_by, classification_error
       FROM tool_metadata
       WHERE tool_name = ? AND connector_id = ?`,
    ).get(uncatalogedTool, computeServerId("123e4567-e89b-12d3-a456-426614174000")) as
      | { risk_type: string | null; classified_by: string | null; classification_error: string | null }
      | undefined;
    const consent = db.prepare(
      `SELECT risk_category, status
       FROM consent_records
       WHERE tool_name = ?
       ORDER BY created_at DESC
       LIMIT 1`,
    ).get(uncatalogedTool) as
      | { risk_category: string; status: string }
      | undefined;

    assert.ok(meta, "failed AI classifications should still create a metadata cache row");
    assert.equal(meta?.risk_type, null);
    assert.equal(meta?.classified_by, "unclassified");
    assert.equal(meta?.classification_error, "API returned 402 — out of credits");

    assert.ok(consent, "the unclassified tool should route to pending consent");
    assert.equal(consent?.risk_category, "unknown");
    assert.equal(consent?.status, "pending");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(configPath, { force: true });
  }
});
