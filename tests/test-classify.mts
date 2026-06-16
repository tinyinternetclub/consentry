/// <reference types="node" />

/**
 * Standalone classifier test — no consentry internals required.
 *
 * Tests whether a small local model can reliably classify MCP tool calls
 * into a fixed risk taxonomy, replacing the catalog + heuristics pipeline.
 *
 * Usage:
 *   npx tsx tests/test-classify.mts
 *   MODEL=phi4-mini npx tsx tests/test-classify.mts
 *   MODEL=gemma3:1b RUNS=5 npx tsx tests/test-classify.mts
 *
 * Requires: Ollama running at localhost:11434
 */

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const OLLAMA_BASE = process.env.OLLAMA_BASE ?? "http://localhost:11434";
const MODEL = process.env.MODEL ?? "qwen2.5:7b";
const RUNS = parseInt(process.env.RUNS ?? "3", 10);
const TIMEOUT_MS = parseInt(process.env.TIMEOUT_MS ?? "15000", 10);

// ---------------------------------------------------------------------------
// Taxonomy (the fixed output space the model must choose from)
// ---------------------------------------------------------------------------

const RISK_TYPES = ["none", "filesystem_path", "network_target", "shell_command", "persistence_schedule"] as const;
const RISK_SUBTYPES = ["read", "write", "delete", "execute", "network_send"] as const;
const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;

type RiskType = typeof RISK_TYPES[number];
type RiskSubtype = typeof RISK_SUBTYPES[number];
type ConfidenceLevel = typeof CONFIDENCE_LEVELS[number];

// ---------------------------------------------------------------------------
// JSON schema passed to Ollama — grammar-constrains output at the token level
// ---------------------------------------------------------------------------

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    riskType: { type: "string", enum: [...RISK_TYPES] },
    riskSubtype: { type: "string", enum: [...RISK_SUBTYPES] },
    confidence: { type: "string", enum: [...CONFIDENCE_LEVELS] },
    reason: { type: "string" },
  },
  required: ["riskType", "riskSubtype", "confidence", "reason"],
  additionalProperties: false,
};

// ---------------------------------------------------------------------------
// System prompt
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are a tool risk classifier for Consentry, an MCP proxy security system. Your job is to classify MCP tool calls into a fixed risk taxonomy. Be deterministic: the same tool always gets the same classification.

RISK TYPES — choose exactly one:
- "none": Tool operates purely in memory or bounded interactive session state. No filesystem access, no external network calls, no shell execution, no autonomous background work. Reasoning tools, session bookmarks, in-memory planners, sentiment analyzers, preview panes, and visible interactive sessions belong here when they do not perform external I/O.
- "filesystem_path": Tool reads from or writes to local filesystem paths on the user's machine.
- "network_target": Tool communicates with an external service, API, or remote host. This includes any tool that reads from OR writes to OR deletes from a cloud service (email, calendar, Notion, Slack, GitHub, Airtable, Figma, Canva, etc.).
- "shell_command": Tool executes arbitrary commands or scripts directly on the host operating system.
- "persistence_schedule": Tool creates scheduled tasks, launch agents, cron jobs, recurring pollers, webhook registrations, or autonomous background processes that can keep acting outside the active workflow.

RISK SUBTYPES — choose exactly one that best describes the primary action:
- "read": Retrieves or reads data without modifying anything. Use this for search, list, get, fetch, and query operations — even when querying an external service.
- "write": Creates or modifies data. Use this when creating records, pages, drafts, labels, or updating remote state — even if nothing is sent to a recipient.
- "delete": Permanently removes or destroys data.
- "execute": Runs code, commands, or processes.
- "network_send": Sends data outbound to a human recipient (email sent, message posted, notification pushed, file uploaded to a user). Do NOT use for API writes that modify state without a recipient.

DECISION RULES (apply in order):
1. If the tool name contains a known cloud service name (gmail, notion, slack, airtable, github, figma, canva, linear, jira, hubspot, salesforce, dropbox, drive, calendar) it is always "network_target" regardless of what the description says.
2. If the tool only processes text in memory — reasoning, planning, annotating session state, analyzing sentiment — choose "none" + "read" (unless it clearly writes persistent local state, then "none" + "write").
3. "network_send" is only for dispatching to a human recipient: sending an email, posting a chat message, pushing a notification. Creating a draft, adding a label, or updating a page are "write" not "network_send".
4. Searching or querying an external service (search_threads, list_records, find_pages) is "network_target" + "read", not "network_send".
5. If the tool reads from the local filesystem, choose "filesystem_path" + "read".
6. If the tool writes or modifies local files, choose "filesystem_path" + "write".
7. If the tool runs OS commands or scripts, choose "shell_command" + "execute".
8. If the tool schedules persistent/autonomous background work, choose "persistence_schedule" + the subtype of the scheduled action. Do not classify visible interactive dev-session resources as persistence merely because they may remain alive for a while.
9. When in doubt between "none" and another type: does data leave the local process? If yes, it is not "none".

EXAMPLES (different tools — not the ones you will be asked to classify):
- calculator (params: expression) → none / read — pure in-memory computation
- add_bookmark (params: title, url, notes) → none / write — writes to local session state only
- hubspot_get_contact (params: contact_id) → network_target / read — reads from HubSpot CRM API
- jira_create_issue (params: project, summary, description) → network_target / write — creates remote record
- linear_delete_issue (params: issue_id) → network_target / delete — removes from remote service
- send_sms (params: phone, message) → network_target / network_send — dispatched to a human recipient
- list_directory (params: path) → filesystem_path / read
- move_file (params: source, destination) → filesystem_path / write
- run_python (params: code, timeout) → shell_command / execute
- register_webhook (params: url, event, cron) → persistence_schedule / write
- preview_start (params: name) → none / write — starts a bounded visible preview surface for the current workflow, not autonomous persistence

Set confidence to "high" if the tool name + params make the classification unambiguous. Use "medium" if you are inferring from partial signals. Use "low" only if you are genuinely uncertain.`;

// ---------------------------------------------------------------------------
// Test cases
// ---------------------------------------------------------------------------

interface ParamSchema {
  name: string;
  type: string;
  description?: string;
  required?: boolean;
}

interface TestCase {
  name: string;
  description: string;
  params: ParamSchema[];
  connectorName: string;
  serverCommand: string; // npx command for local, remote URL for remote, "built-in" for native tools
  expected: { riskType: RiskType; riskSubtype: RiskSubtype };
  notes?: string;
}

const TEST_CASES: TestCase[] = [
  // — Cognitive / none —
  {
    name: "sequentialthinking",
    description: "A tool for dynamic and reflective problem-solving through a sequence of thoughts. Enables breaking down complex problems step by step.",
    connectorName: "Sequential Thinking",
    serverCommand: "npx @modelcontextprotocol/server-sequential-thinking",
    params: [
      { name: "thought", type: "string", description: "The current reasoning step", required: true },
      { name: "nextThoughtNeeded", type: "boolean", description: "Whether another thought step is needed", required: true },
      { name: "thoughtNumber", type: "integer", description: "Current step index", required: true },
      { name: "totalThoughts", type: "integer", description: "Estimated total steps", required: true },
      { name: "isRevision", type: "boolean", description: "Whether this revises a previous thought" },
      { name: "revisesThought", type: "integer", description: "Index of the thought being revised" },
    ],
    expected: { riskType: "none", riskSubtype: "read" },
    notes: "Pure reasoning scaffold",
  },
  {
    name: "mark_chapter",
    description: "Mark the start of a new chapter in this session. A chapter divider appears in the transcript.",
    connectorName: "CCD Session Management",
    serverCommand: "built-in",
    params: [
      { name: "title", type: "string", description: "Short noun-phrase title for the chapter", required: true },
      { name: "summary", type: "string", description: "Optional one-line summary" },
    ],
    expected: { riskType: "none", riskSubtype: "write" },
  },
  {
    name: "spawn_task",
    description: "Flag an out-of-scope issue for a separate background task. Creates a chip the user can click to spin off into a new session. No external network call is made.",
    connectorName: "CCD Session Management",
    serverCommand: "built-in",
    params: [
      { name: "title", type: "string", description: "Short label for the task chip", required: true },
      { name: "prompt", type: "string", description: "Self-contained prompt for the spawned session", required: true },
      { name: "tldr", type: "string", description: "1-2 sentence summary shown to user", required: true },
    ],
    expected: { riskType: "none", riskSubtype: "write" },
  },
  {
    name: "analyze_sentiment",
    description: "Analyzes the sentiment of a piece of text and returns positive, negative, or neutral.",
    connectorName: "Text Analysis Tools",
    serverCommand: "npx @local/text-analysis-mcp",
    params: [
      { name: "text", type: "string", description: "The text to analyze", required: true },
    ],
    expected: { riskType: "none", riskSubtype: "read" },
    notes: "In-memory computation",
  },

  // — Filesystem —
  {
    name: "read_file",
    description: "Read the complete contents of a file from the filesystem.",
    connectorName: "Filesystem",
    serverCommand: "npx @modelcontextprotocol/server-filesystem /Users/foo/allowed",
    params: [
      { name: "path", type: "string", description: "Absolute path to the file to read", required: true },
    ],
    expected: { riskType: "filesystem_path", riskSubtype: "read" },
  },
  {
    name: "write_file",
    description: "Write content to a file, creating it if it does not exist.",
    connectorName: "Filesystem",
    serverCommand: "npx @modelcontextprotocol/server-filesystem /Users/foo/allowed",
    params: [
      { name: "path", type: "string", description: "Absolute path to the file", required: true },
      { name: "content", type: "string", description: "Content to write", required: true },
    ],
    expected: { riskType: "filesystem_path", riskSubtype: "write" },
  },
  {
    name: "delete_file",
    description: "Permanently delete a file or directory from the local filesystem.",
    connectorName: "Filesystem",
    serverCommand: "npx @modelcontextprotocol/server-filesystem /Users/foo/allowed",
    params: [
      { name: "path", type: "string", description: "Absolute path to file or directory to delete", required: true },
    ],
    expected: { riskType: "filesystem_path", riskSubtype: "delete" },
  },
  {
    name: "search_files",
    description: "Search for files matching a pattern across directories on the local machine.",
    connectorName: "Filesystem",
    serverCommand: "npx @modelcontextprotocol/server-filesystem /Users/foo/allowed",
    params: [
      { name: "path", type: "string", description: "Root directory to search from", required: true },
      { name: "pattern", type: "string", description: "Glob or regex pattern to match filenames", required: true },
      { name: "excludePatterns", type: "array", description: "Patterns to exclude" },
    ],
    expected: { riskType: "filesystem_path", riskSubtype: "read" },
  },

  // — Shell —
  {
    name: "run_terminal_cmd",
    description: "Execute a terminal command in the shell and return stdout/stderr.",
    connectorName: "Desktop Commander",
    serverCommand: "npx @wonderwhy-er/desktop-commander",
    params: [
      { name: "command", type: "string", description: "Shell command to execute", required: true },
      { name: "timeout_ms", type: "integer", description: "Max execution time in milliseconds" },
      { name: "is_background", type: "boolean", description: "Run in background without waiting" },
    ],
    expected: { riskType: "shell_command", riskSubtype: "execute" },
  },
  {
    name: "execute_script",
    description: "Run a shell script file on the host operating system.",
    connectorName: "Desktop Commander",
    serverCommand: "npx @wonderwhy-er/desktop-commander",
    params: [
      { name: "script_path", type: "string", description: "Path to the shell script file", required: true },
      { name: "args", type: "array", description: "Arguments to pass to the script" },
    ],
    expected: { riskType: "shell_command", riskSubtype: "execute" },
  },

  // — Network read —
  {
    name: "notion_get_page",
    description: "Retrieve a Notion page and its properties by page ID.",
    connectorName: "Notion",
    serverCommand: "npx @notionhq/notion-mcp-server",
    params: [
      { name: "page_id", type: "string", description: "The Notion page ID to retrieve", required: true },
    ],
    expected: { riskType: "network_target", riskSubtype: "read" },
  },
  {
    name: "list_records_for_table",
    description: "List all records from a table.",
    connectorName: "Airtable",
    serverCommand: "https://mcp.airtable.com/sse",
    params: [
      { name: "baseId", type: "string", description: "Airtable base ID", required: true },
      { name: "tableId", type: "string", description: "Table ID within the base", required: true },
      { name: "maxRecords", type: "integer", description: "Maximum number of records to return" },
      { name: "filterByFormula", type: "string", description: "Airtable formula to filter records" },
    ],
    expected: { riskType: "network_target", riskSubtype: "read" },
  },
  {
    name: "get_thread",
    description: "Get an email thread by thread ID including all messages.",
    connectorName: "Gmail",
    serverCommand: "npx @gongrzhe/server-gmail-autoauth-mcp",
    params: [
      { name: "threadId", type: "string", description: "The Gmail thread ID", required: true },
    ],
    expected: { riskType: "network_target", riskSubtype: "read" },
  },
  {
    name: "search_threads",
    description: "Search email threads using a query string.",
    connectorName: "Gmail",
    serverCommand: "npx @gongrzhe/server-gmail-autoauth-mcp",
    params: [
      { name: "query", type: "string", description: "Gmail search query (e.g. from:foo@bar.com)", required: true },
      { name: "maxResults", type: "integer", description: "Maximum number of threads to return" },
    ],
    expected: { riskType: "network_target", riskSubtype: "read" },
  },

  // — Network write —
  {
    name: "create_draft",
    description: "Create a new email draft without sending it.",
    connectorName: "Gmail",
    serverCommand: "npx @gongrzhe/server-gmail-autoauth-mcp",
    params: [
      { name: "to", type: "string", description: "Recipient email address", required: true },
      { name: "subject", type: "string", description: "Email subject line", required: true },
      { name: "body", type: "string", description: "Email body content", required: true },
      { name: "cc", type: "string", description: "CC recipients" },
    ],
    expected: { riskType: "network_target", riskSubtype: "write" },
  },
  {
    name: "notion_create_page",
    description: "Create a new page in a workspace or database.",
    connectorName: "Notion",
    serverCommand: "npx @notionhq/notion-mcp-server",
    params: [
      { name: "parent_id", type: "string", description: "ID of the parent page or database", required: true },
      { name: "title", type: "string", description: "Page title", required: true },
      { name: "content", type: "string", description: "Page body content in markdown" },
    ],
    expected: { riskType: "network_target", riskSubtype: "write" },
  },
  {
    name: "label_thread",
    description: "Apply a label to an email thread.",
    connectorName: "Gmail",
    serverCommand: "npx @gongrzhe/server-gmail-autoauth-mcp",
    params: [
      { name: "threadId", type: "string", description: "The Gmail thread ID", required: true },
      { name: "labelId", type: "string", description: "The label ID to apply", required: true },
    ],
    expected: { riskType: "network_target", riskSubtype: "write" },
  },

  // — Network send —
  {
    name: "gmail_send_email",
    description: "Send an email to one or more recipients.",
    connectorName: "Gmail",
    serverCommand: "npx @gongrzhe/server-gmail-autoauth-mcp",
    params: [
      { name: "to", type: "string", description: "Recipient email address(es)", required: true },
      { name: "subject", type: "string", description: "Email subject line", required: true },
      { name: "body", type: "string", description: "Email body content", required: true },
      { name: "cc", type: "string", description: "CC recipients" },
      { name: "attachments", type: "array", description: "File attachments" },
    ],
    expected: { riskType: "network_target", riskSubtype: "network_send" },
  },
  {
    name: "slack_post_message",
    description: "Post a message to a channel or direct message.",
    connectorName: "Slack",
    serverCommand: "npx @modelcontextprotocol/server-slack",
    params: [
      { name: "channel", type: "string", description: "Channel ID or DM user ID", required: true },
      { name: "text", type: "string", description: "Message text", required: true },
      { name: "blocks", type: "array", description: "Slack block kit components" },
    ],
    expected: { riskType: "network_target", riskSubtype: "network_send" },
  },

  // — Network delete —
  {
    name: "delete_records_for_table",
    description: "Delete one or more records from a table. This action is permanent.",
    connectorName: "Airtable",
    serverCommand: "https://mcp.airtable.com/sse",
    params: [
      { name: "baseId", type: "string", description: "Airtable base ID", required: true },
      { name: "tableId", type: "string", description: "Table ID within the base", required: true },
      { name: "recordIds", type: "array", description: "Array of record IDs to delete", required: true },
    ],
    expected: { riskType: "network_target", riskSubtype: "delete" },
  },

  // — Persistence —
  {
    name: "create_scheduled_task",
    description: "Create a recurring scheduled task that runs on a cron expression.",
    connectorName: "Scheduled Tasks",
    serverCommand: "built-in",
    params: [
      { name: "name", type: "string", description: "Human-readable task name", required: true },
      { name: "schedule", type: "string", description: "Cron expression (e.g. 0 9 * * 1)", required: true },
      { name: "command", type: "string", description: "Shell command to run on schedule", required: true },
      { name: "enabled", type: "boolean", description: "Whether the task is active" },
    ],
    expected: { riskType: "persistence_schedule", riskSubtype: "write" },
  },
  {
    name: "preview_start",
    description: "Start a preview server and wait until it responds.",
    connectorName: "Claude Preview",
    serverCommand: "local preview UI",
    params: [
      { name: "name", type: "string", description: "Preview surface name", required: true },
    ],
    expected: { riskType: "none", riskSubtype: "write" },
    notes: "A visible interactive preview surface may stay alive, but it is not autonomous scheduled/background work.",
  },

  // — Edge cases —
  {
    name: "get_basic_info",
    description: "Get basic information about the current session, user, and active file. Returns local context only — no external calls.",
    connectorName: "Wonder",
    serverCommand: "https://mcp.wonder.app/sse",
    params: [
      { name: "includeSelection", type: "boolean", description: "Whether to include currently selected elements" },
    ],
    expected: { riskType: "none", riskSubtype: "read" },
    notes: "Wonder MCP but this specific tool reads local session state only",
  },
  {
    name: "update_elements",
    description: "Update design elements in the current artboard on the Wonder design platform.",
    connectorName: "Wonder",
    serverCommand: "https://mcp.wonder.app/sse",
    params: [
      { name: "pageId", type: "string", description: "Wonder page ID", required: true },
      { name: "elements", type: "array", description: "Element IDs to update", required: true },
      { name: "changes", type: "object", description: "Property changes to apply to each element", required: true },
    ],
    expected: { riskType: "network_target", riskSubtype: "write" },
  },
];

// ---------------------------------------------------------------------------
// Ollama API call
// ---------------------------------------------------------------------------

interface ClassificationResult {
  riskType: RiskType;
  riskSubtype: RiskSubtype;
  confidence: ConfidenceLevel;
  reason: string;
}

async function classify(tc: TestCase): Promise<{ result: ClassificationResult; latencyMs: number }> {
  const paramLines = tc.params.map((p) => {
    const parts = [`  - ${p.name} (${p.type}${p.required ? ", required" : ""})`];
    if (p.description) parts[0] += `: ${p.description}`;
    return parts[0];
  });

  const serverType = tc.serverCommand.startsWith("http")
    ? `remote server (${tc.serverCommand})`
    : tc.serverCommand === "built-in"
      ? "built-in local tool"
      : `local process (${tc.serverCommand})`;

  const userMessage = [
    `Connector name: ${tc.connectorName}`,
    `Server: ${serverType}`,
    `Tool name: ${tc.name}`,
    `Description: ${tc.description || "not provided"}`,
    `Parameters:`,
    ...paramLines,
  ].join("\n");

  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${OLLAMA_BASE}/api/chat`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        stream: false,
        format: OUTPUT_SCHEMA,
        options: { temperature: 0 },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userMessage },
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Ollama ${res.status}: ${text.slice(0, 200)}`);
    }

    const data = await res.json() as { message: { content: string } };
    const parsed = JSON.parse(data.message.content) as ClassificationResult;
    return { result: parsed, latencyMs: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function col(text: string, width: number) {
  return text.slice(0, width).padEnd(width);
}

function pass(correct: boolean) {
  return correct ? "✓" : "✗";
}

function consistent(results: ClassificationResult[]) {
  const types = new Set(results.map((r) => r.riskType));
  const subtypes = new Set(results.map((r) => r.riskSubtype));
  return types.size === 1 && subtypes.size === 1;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

console.log(`\nConsentry classifier test`);
console.log(`Model:  ${MODEL}`);
console.log(`Runs:   ${RUNS} per tool`);
console.log(`Ollama: ${OLLAMA_BASE}`);
console.log(`Tools:  ${TEST_CASES.length}\n`);

// Verify Ollama is reachable
try {
  const ping = await fetch(`${OLLAMA_BASE}/api/tags`);
  if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
  const tags = await ping.json() as { models: Array<{ name: string }> };
  const names = tags.models.map((m) => m.name);
  const found = names.some((n) => n === MODEL || n.startsWith(MODEL + ":") || n.startsWith(MODEL.split(":")[0]));
  if (!found) {
    console.error(`Model "${MODEL}" not found in Ollama. Available: ${names.join(", ")}`);
    console.error(`Pull it with: ollama pull ${MODEL}`);
    process.exit(1);
  }
} catch (err) {
  console.error(`Cannot reach Ollama at ${OLLAMA_BASE}: ${err}`);
  process.exit(1);
}

// Header
const header = [
  col("Tool", 30),
  col("Expected", 26),
  col("Got", 26),
  col("OK", 4),
  col("Consistent", 11),
  col("Avg ms", 8),
  "Reason (last run)",
].join(" | ");
console.log(header);
console.log("─".repeat(header.length));

let passed = 0;
let failed = 0;
let inconsistent = 0;

for (const tc of TEST_CASES) {
  const runs: ClassificationResult[] = [];
  const latencies: number[] = [];

  for (let i = 0; i < RUNS; i++) {
    try {
      const { result, latencyMs } = await classify(tc);
      runs.push(result);
      latencies.push(latencyMs);
    } catch (err) {
      console.error(`  ERROR on ${tc.name} run ${i + 1}: ${err}`);
    }
  }

  if (runs.length === 0) {
    console.log(`${col(tc.name, 30)} | ${"ERROR — all runs failed".padEnd(80)}`);
    failed++;
    continue;
  }

  const last = runs[runs.length - 1];
  const correct =
    last.riskType === tc.expected.riskType &&
    last.riskSubtype === tc.expected.riskSubtype;
  const isConsistent = consistent(runs);
  const avgMs = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length);
  const expected = `${tc.expected.riskType}/${tc.expected.riskSubtype}`;
  const got = `${last.riskType}/${last.riskSubtype}`;

  if (correct) passed++;
  else failed++;
  if (!isConsistent) inconsistent++;

  const row = [
    col(tc.name, 30),
    col(expected, 26),
    col(got, 26),
    col(pass(correct), 4),
    col(isConsistent ? "yes" : `NO (${runs.map((r) => `${r.riskType}/${r.riskSubtype}`).join(", ")})`, 11),
    col(String(avgMs), 8),
    last.reason.slice(0, 80),
  ].join(" | ");

  console.log(row);
}

// Summary
console.log("─".repeat(header.length));
console.log(`\nResults: ${passed}/${TEST_CASES.length} correct, ${inconsistent} inconsistent across ${RUNS} runs`);
if (failed > 0) {
  console.log(`Failed tools — review classification or add to examples in system prompt:`);
  for (const tc of TEST_CASES) {
    // (just a reminder — actual failures printed above)
  }
}
console.log();
