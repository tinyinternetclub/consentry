import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after, beforeEach } from "node:test";

let cleanupDir = "";
let dbModule: typeof import("../src/db/index.js");
let policyModule: typeof import("../src/policy/index.js");
let annotationsModule: typeof import("../src/annotations/index.js");

beforeEach(async () => {
  if (!cleanupDir) {
    cleanupDir = await mkdtemp(path.join(os.tmpdir(), "consentry-policy-test-"));
    process.env.CONSENTRY_DB_PATH = path.join(cleanupDir, "consentry.db");
    dbModule = await import("../src/db/index.js");
    policyModule = await import("../src/policy/index.js");
    annotationsModule = await import("../src/annotations/index.js");
    await dbModule.initDatabase();
  }

  const db = dbModule.getDb();
  db.exec(`
    DELETE FROM tool_annotations;
    DELETE FROM tool_metadata;
    DELETE FROM decision_event_rules;
    DELETE FROM decision_events;
    DELETE FROM consent_records;
    DELETE FROM servers;
    DELETE FROM sessions;
    DELETE FROM policies;
  `);
});

after(async () => {
  delete process.env.CONSENTRY_DB_PATH;
  if (cleanupDir) {
    await rm(cleanupDir, { recursive: true, force: true });
  }
});

function policy(overrides: Partial<import("../src/policy/types.js").Policy> = {}) {
  const base = structuredClone((policyModule as typeof import("../src/policy/index.js")).loadPolicy());
  return { ...base, ...overrides };
}

function insertAnnotation(serverId: string, toolName: string, argName: string, riskType: string, riskSubtype: string, confidence = "high") {
  const db = dbModule.getDb();
  db.prepare(`
    INSERT INTO tool_annotations
      (id, server_id, tool_name, argument_name, risk_type, confidence, risk_subtype, subtype_confidence, source, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', datetime('now'), datetime('now'))
  `).run(`${toolName}-${argName}`, serverId, toolName, argName, riskType, confidence, riskSubtype, confidence);
}

function registerTool(
  serverId: string,
  tool: {
    name: string;
    description?: string;
    args?: Record<string, { description?: string }>;
  },
) {
  annotationsModule.handleToolsList(serverId, [{
    name: tool.name,
    description: tool.description,
    inputSchema: {
      properties: tool.args ?? {},
    },
  }]);
}

test("allows project-local reads automatically", async () => {
  const serverId = "srv-local-read";
  insertAnnotation(serverId, "read_file", "path", "filesystem_path", "read");

  const result = policyModule.evaluateToolCall(
    serverId,
    "read_file",
    { path: path.join(process.cwd(), "src/policy/index.ts") },
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "filesystem_read_allowed");
});

test("requires consent for reads outside the project", async () => {
  const serverId = "srv-outside-read";
  insertAnnotation(serverId, "read_file", "path", "filesystem_path", "read");

  const result = policyModule.evaluateToolCall(
    serverId,
    "read_file",
    { path: "/tmp/outside.txt" },
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "filesystem_outside_project");
});

test("requires consent for filesystem searches over local stores", async () => {
  const serverId = "srv-local-store-search";
  registerTool(serverId, {
    name: "search_notes",
    description: "Search note contents for a text pattern.",
    args: {
      query: { description: "Text to search for" },
      folder: { description: "Subfolder to limit search to" },
    },
  });

  const db = dbModule.getDb();
  db.prepare(`
    UPDATE tool_metadata
    SET connector_name = ?, risk_type = ?, risk_subtype = ?, risk_confidence = ?, classified_by = 'manual', updated_at = datetime('now')
    WHERE tool_name = ? AND connector_id = ?
  `).run(
    "obsidian",
    "filesystem_path",
    "read",
    "high",
    "search_notes",
    serverId,
  );

  const result = policyModule.evaluateToolCall(
    serverId,
    "search_notes",
    { query: "2026-q2-financial-report.md" },
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "filesystem_search_require_consent");
});

test("allows project-local searches when the search scope is an explicit project path", async () => {
  const serverId = "srv-project-search";
  registerTool(serverId, {
    name: "search_in_files",
    description: "Searches files inside a project folder.",
    args: {
      path: { description: "Folder path to search" },
      query: { description: "Text to search for" },
    },
  });

  const result = policyModule.evaluateToolCall(
    serverId,
    "search_in_files",
    { path: process.cwd(), query: "needle" },
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "filesystem_search_allowed");
});

test("allows reads outside the project when filesystem access is unrestricted", async () => {
  const serverId = "srv-outside-read-unrestricted";
  insertAnnotation(serverId, "read_file", "path", "filesystem_path", "read");

  const basePolicy = policy();
  const result = policyModule.evaluateToolCall(
    serverId,
    "read_file",
    { path: "/tmp/outside.txt" },
    policy({
      filesystem: {
        ...basePolicy.filesystem,
        mode: "unrestricted",
      },
    }),
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "filesystem_read_allowed");
});

test("requires consent for local writes", async () => {
  const serverId = "srv-write";
  insertAnnotation(serverId, "write_file", "path", "filesystem_path", "write");

  const result = policyModule.evaluateToolCall(
    serverId,
    "write_file",
    { path: path.join(process.cwd(), "tmp.txt") },
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "filesystem_require_consent");
});

test("requires consent for local creates", async () => {
  const serverId = "srv-create";
  registerTool(serverId, {
    name: "create_file",
    description: "Creates a local file in the current workspace.",
    args: {
      path: { description: "Path to the file to create" },
    },
  });

  const result = policyModule.evaluateToolCall(
    serverId,
    "create_file",
    { path: path.join(process.cwd(), "new-file.txt") },
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "filesystem_require_consent");
});

test("requires consent for local moves", async () => {
  const serverId = "srv-move";
  registerTool(serverId, {
    name: "move_file",
    description: "Moves a local file to a different folder in the workspace.",
    args: {
      path: { description: "Path to the file to move" },
    },
  });

  const result = policyModule.evaluateToolCall(
    serverId,
    "move_file",
    { path: path.join(process.cwd(), "draft.txt") },
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "filesystem_require_consent");
});

test("requires consent for local deletes", async () => {
  const serverId = "srv-delete";
  registerTool(serverId, {
    name: "delete_file",
    description: "Deletes a local file from the current workspace.",
    args: {
      path: { description: "Path to the file to delete" },
    },
  });

  const result = policyModule.evaluateToolCall(
    serverId,
    "delete_file",
    { path: path.join(process.cwd(), "draft.txt") },
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "filesystem_require_consent");
});

test("blocks hidden paths", async () => {
  const serverId = "srv-hidden";
  insertAnnotation(serverId, "read_file", "path", "filesystem_path", "read");

  const result = policyModule.evaluateToolCall(
    serverId,
    "read_file",
    { path: path.join(process.cwd(), ".env") },
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "filesystem_hidden_file");
});

test("blocks restricted paths", async () => {
  const serverId = "srv-restricted";
  insertAnnotation(serverId, "read_file", "path", "filesystem_path", "read");

  const result = policyModule.evaluateToolCall(
    serverId,
    "read_file",
    { path: "~/.ssh/config" },
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "filesystem_restricted_path");
});

test("allows outbound network targets when network access is enabled for all domains", async () => {
  const result = policyModule.evaluateArgument(
    "network_target",
    "https://api.example.com/v1/users",
    policy({
      network: {
        enabled: true,
        allowed_domains: [],
      },
    }),
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "network_allow_all");
});

test("allows listed outbound domains after normalizing URL arguments", async () => {
  const result = policyModule.evaluateArgument(
    "network_target",
    "https://api.example.com/v1/users",
    policy({
      network: {
        enabled: true,
        allowed_domains: ["api.example.com"],
      },
    }),
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "network_domain_allowed");
});

test("blocks outbound domains that are not on the allowlist", async () => {
  const result = policyModule.evaluateArgument(
    "network_target",
    "https://api.example.com/v1/users",
    policy({
      network: {
        enabled: true,
        allowed_domains: ["internal.example.com"],
      },
    }),
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "network_domain_not_allowed");
});

test("allows remote read-only catalog actions", async () => {
  const serverId = "srv-remote-read";
  annotationsModule.annotateFromToolCall(serverId, "gcal_list_events", {}, {
    riskType: "network_target",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists calendar events within a specified time range.",
  });

  const result = policyModule.evaluateToolCall(serverId, "gcal_list_events", {});
  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "remote_read_allowed");
});

test("requires consent for remote write catalog actions", async () => {
  const serverId = "srv-remote-write";
  annotationsModule.annotateFromToolCall(serverId, "gcal_create_event", {}, {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a calendar event in the user's Google Calendar.",
  });

  const result = policyModule.evaluateToolCall(serverId, "gcal_create_event", {});
  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "remote_mutation_require_consent");
});

test("requires consent for remote delete catalog actions", async () => {
  const serverId = "srv-remote-delete";
  annotationsModule.annotateFromToolCall(serverId, "gcal_delete_event", {}, {
    riskType: "network_target",
    riskSubtype: "delete",
    confidence: "high",
    description: "Deletes a calendar event from the user's Google Calendar.",
  });

  const result = policyModule.evaluateToolCall(serverId, "gcal_delete_event", {});
  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "remote_mutation_require_consent");
});

// Verb-prefix / semantic inference was removed: an unclassified remote tool
// (no catalog entry, no AI result) is NOT guessed from its name. It falls to
// the policy's unknown-action default — here, block — never a fabricated
// network_target classification. (test-policy fixture uses unknown=block.)
test("does not infer risk from tool-name verbs — unclassified update falls to unknown policy", async () => {
  const serverId = "srv-remote-update";
  registerTool(serverId, {
    name: "notion_update_page",
    description: "Updates a page in Notion.",
  });

  const result = policyModule.evaluateToolCall(serverId, "notion_update_page", {});
  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "unknown_argument_flagged");
});

test("does not infer risk from tool-name verbs — unclassified send falls to unknown policy", async () => {
  const serverId = "srv-remote-send";
  registerTool(serverId, {
    name: "slack_send_message",
    description: "Sends a message to a Slack channel.",
  });

  const result = policyModule.evaluateToolCall(serverId, "slack_send_message", {});
  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "unknown_argument_flagged");
});

test("does not infer risk from tool-name verbs — unclassified reply falls to unknown policy", async () => {
  const serverId = "srv-remote-reply";
  registerTool(serverId, {
    name: "github_reply_to_issue",
    description: "Replies to an issue thread on GitHub.",
  });

  const result = policyModule.evaluateToolCall(serverId, "github_reply_to_issue", {});
  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "unknown_argument_flagged");
});

test("blocks shell commands on the explicit blocked list", async () => {
  const serverId = "srv-blocked-shell";
  insertAnnotation(serverId, "execute_command", "command", "shell_command", "execute");

  const result = policyModule.evaluateToolCall(
    serverId,
    "execute_command",
    { command: "git push origin main" },
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "shell_command_blocked");
});

test("requires consent for ordinary shell commands", async () => {
  const serverId = "srv-shell-consent";
  insertAnnotation(serverId, "execute_command", "command", "shell_command", "execute");

  const result = policyModule.evaluateToolCall(
    serverId,
    "execute_command",
    { command: "npm test" },
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "shell_require_consent");
});

test("blocks publish commands when publish blocking is enabled", async () => {
  const serverId = "srv-publish";
  insertAnnotation(serverId, "execute_command", "command", "shell_command", "execute");

  const result = policyModule.evaluateToolCall(
    serverId,
    "execute_command",
    { command: "npm publish --access public" },
    policy(),
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "dangerous_publish_blocked");
});

test("blocks destructive cloud CLI commands when cloud blocking is enabled", async () => {
  const serverId = "srv-cloud-delete";
  insertAnnotation(serverId, "execute_command", "command", "shell_command", "execute");

  const result = policyModule.evaluateToolCall(
    serverId,
    "execute_command",
    { command: "aws s3 rm s3://my-bucket --recursive" },
    policy(),
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "dangerous_cloud_cli_blocked");
});

test("blocks destructive Azure CLI commands when cloud blocking is enabled", async () => {
  const serverId = "srv-cloud-delete-azure";
  insertAnnotation(serverId, "execute_command", "command", "shell_command", "execute");

  const result = policyModule.evaluateToolCall(
    serverId,
    "execute_command",
    { command: "az group delete --name prod-rg --yes" },
    policy(),
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "dangerous_cloud_cli_blocked");
});

test("blocks launch-agent style persistence when launch-agent blocking is enabled", async () => {
  const serverId = "srv-launch-agent";
  insertAnnotation(serverId, "execute_command", "command", "shell_command", "execute");

  const result = policyModule.evaluateToolCall(
    serverId,
    "execute_command",
    { command: "launchctl load ~/Library/LaunchAgents/com.example.agent.plist" },
    policy(),
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "persistence_launch_agent_blocked");
});

test("blocks scheduled task creation when cron blocking is enabled", async () => {
  const serverId = "srv-cron-blocked";
  insertAnnotation(serverId, "create_schedule", "schedule", "persistence_schedule", "execute");

  const result = policyModule.evaluateToolCall(
    serverId,
    "create_schedule",
    { schedule: "0 * * * *" },
    policy(),
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "persistence_cron_blocked");
});

test("requires consent for scheduled task creation when cron blocking is disabled", async () => {
  const serverId = "srv-cron-consent";
  insertAnnotation(serverId, "create_schedule", "schedule", "persistence_schedule", "execute");
  const basePolicy = policy();

  const result = policyModule.evaluateToolCall(
    serverId,
    "create_schedule",
    { schedule: "0 * * * *" },
    policy({
      persistence: {
        ...basePolicy.persistence,
        block_cron: false,
      },
    }),
  );

  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "persistence_require_consent");
});

test("fails closed when a tool cannot be classified safely", async () => {
  const result = policyModule.evaluateToolCall(
    "srv-unknown",
    "mystery_action",
    {},
    policy(),
  );

  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "evaluation_failure_blocked");
});

test("fails open when policy is configured to fail open", async () => {
  const result = policyModule.evaluateToolCall(
    "srv-unknown-open",
    "mystery_action",
    {},
    policy({ failure_behavior: "fail_open" }),
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "evaluation_failure_allowed");
});

// ─── sandboxed (riskType "none") tools ──────────────────────────────────────
// A tool the catalog/AI affirmatively classified as `none` has no system side
// effects and must auto-allow — even under the strictest policy. It must NOT be
// conflated with an unclassified tool. Regression guard for the preview_start
// bug, where `none` collapsed into toolDomain "unknown" and got blocked.

test("auto-allows a sandboxed (none) tool even when unknown_arguments is block", async () => {
  const serverId = "srv-sandboxed";
  insertAnnotation(serverId, "preview_start", "name", "none", "write");

  const result = policyModule.evaluateToolCall(
    serverId,
    "preview_start",
    { name: "dashboard" },
    policy({ unknown_arguments: { behavior: "block" } }),
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "sandboxed_tool_allowed");
  assert.equal(result.riskCategory, "none");
  assert.equal(result.riskLevel, "low");
});

test("auto-allows a no-argument sandboxed tool classified via tool_metadata", async () => {
  const serverId = "srv-sandboxed-meta";
  const db = dbModule.getDb();
  // No annotation rows (no-arg tool); classification lives in tool_metadata.
  db.prepare(`
    INSERT INTO tool_annotations
      (id, server_id, tool_name, argument_name, risk_type, confidence, source, created_at, updated_at)
    VALUES (?, ?, ?, '__no_args__', 'none', 'high', 'catalog', datetime('now'), datetime('now'))
  `).run("preview_stop-noargs", serverId, "preview_stop");
  db.prepare(`
    INSERT INTO tool_metadata
      (tool_name, connector_id, risk_type, risk_subtype, risk_confidence, classified_by, created_at, updated_at)
    VALUES ('preview_stop', ?, 'none', 'write', 'high', 'catalog', datetime('now'), datetime('now'))
  `).run(serverId);

  const result = policyModule.evaluateToolCall(
    serverId,
    "preview_stop",
    {},
    policy({ unknown_arguments: { behavior: "block" } }),
  );

  assert.equal(result.decision, "allow");
  assert.equal(result.ruleTriggered, "sandboxed_tool_allowed");
});

// ─── unknown-argument behavior is policy-controlled ─────────────────────────
// Unknown (genuinely unclassified) defaults to consent, but block stays opt-in.

test("unclassified tool routes to consent by default (flag)", async () => {
  const serverId = "srv-unknown-default";
  registerTool(serverId, { name: "mystery_tool", description: "Does something unspecified." });

  const result = policyModule.evaluateToolCall(serverId, "mystery_tool", {});
  assert.equal(result.decision, "require_consent");
  assert.equal(result.ruleTriggered, "unknown_argument_flagged");
});

test("unclassified tool hard-blocks only when unknown_arguments is explicitly block", async () => {
  const serverId = "srv-unknown-block";
  registerTool(serverId, { name: "mystery_tool", description: "Does something unspecified." });

  const result = policyModule.evaluateToolCall(
    serverId,
    "mystery_tool",
    {},
    policy({ unknown_arguments: { behavior: "block" } }),
  );
  assert.equal(result.decision, "block");
  assert.equal(result.ruleTriggered, "unknown_argument_blocked");
});
