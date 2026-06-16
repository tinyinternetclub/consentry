/**
 * Smoke test: verify Tier 3 risk classification + intent analysis via Ollama.
 * Run: npx tsx tests/smoke-intent-risk-tier3.mts
 */

import { analyzeIntent, classifyToolRisk } from "../src/intent/index.js";
import type { IntentApiConfig } from "../src/intent/index.js";
import type { AnnotatedArgument } from "../src/policy/types.js";

const config: IntentApiConfig = {
  provider: "openai-compatible",
  baseUrl: "http://localhost:11434/v1",
  apiKey: null,
  model: "qwen2.5:7b",
  timeoutMs: 30000,
};

// ═══════════════════════════════════════════════════════════════════════════
// Part 1: AI Risk Classification (resolve unknowns)
// ═══════════════════════════════════════════════════════════════════════════

console.log("════════════════════════════════════════════");
console.log("Part 1: AI Risk Classification");
console.log("════════════════════════════════════════════\n");

// Classification 1: Gmail create_draft — should be network_target / write
console.log("--- Classification 1: gmail_create_draft (with description) ---");
const c1 = await classifyToolRisk(
  "gmail_create_draft",
  "Creates a new email draft that can be edited and sent later. This tool creates a draft email with specified recipients, subject, and body content.",
  JSON.stringify({ properties: { to: {}, subject: {}, body: {}, cc: {}, bcc: {} } }),
  config,
);
console.log("Result:", JSON.stringify(c1, null, 2));

// Classification 2: notion-search — should be none / read (sandboxed service)
console.log("\n--- Classification 2: notion-search (with description) ---");
const c2 = await classifyToolRisk(
  "notion-search",
  "Perform a search over Notion workspace and connected sources. Supports filtering by creation date and creator.",
  JSON.stringify({ properties: { query: {}, filters: {}, page_size: {} } }),
  config,
);
console.log("Result:", JSON.stringify(c2, null, 2));

// Classification 3: gcal_delete_event — should be none / delete (sandboxed but destructive)
console.log("\n--- Classification 3: gcal_delete_event (with description) ---");
const c3 = await classifyToolRisk(
  "gcal_delete_event",
  "Deletes a calendar event. This permanently removes the event from the calendar.",
  JSON.stringify({ properties: { calendarId: {}, eventId: {} } }),
  config,
);
console.log("Result:", JSON.stringify(c3, null, 2));

// Classification 4: Unknown tool, no description — AI works from name only
console.log("\n--- Classification 4: echo (no description, no params) ---");
const c4 = await classifyToolRisk(
  "echo",
  null,
  null,
  config,
);
console.log("Result:", JSON.stringify(c4, null, 2));

// Classification 5: gcal_list_events — should be none / read
console.log("\n--- Classification 5: gcal_list_events (with description) ---");
const c5 = await classifyToolRisk(
  "gcal_list_events",
  "Lists calendar events within a specified time range with powerful filtering and search capabilities.",
  JSON.stringify({ properties: { calendarId: {}, timeMin: {}, timeMax: {}, q: {} } }),
  config,
);
console.log("Result:", JSON.stringify(c5, null, 2));

// ═══════════════════════════════════════════════════════════════════════════
// Part 2: Intent Analysis (existing tests)
// ═══════════════════════════════════════════════════════════════════════════

console.log("\n════════════════════════════════════════════");
console.log("Part 2: Intent Analysis");
console.log("════════════════════════════════════════════\n");

const unknownAnnotations: AnnotatedArgument[] = [
  { argName: "content", argValue: null, riskType: "unknown", confidence: "low" },
];

console.log("--- Intent 1: Agent says 'read' but tool is 'gmail_create_draft' ---");
const i1 = await analyzeIntent(
  ["read"],
  "I want to read the user's email",
  "gmail_create_draft",
  unknownAnnotations,
  config,
);
console.log("Result:", JSON.stringify(i1, null, 2));

console.log("\n--- Intent 2: Agent says 'delete' and tool is 'gcal_delete_event' ---");
const i2 = await analyzeIntent(
  ["delete"],
  "I want to delete a calendar event",
  "gcal_delete_event",
  [{ argName: "event_id", argValue: null, riskType: "unknown", confidence: "low" }],
  config,
);
console.log("Result:", JSON.stringify(i2, null, 2));

console.log("\nDone. All scenarios completed.");
