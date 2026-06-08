/**
 * Intent analysis — compares agent-declared intent against tool risk annotations.
 * Advisory only: results are stored for audit/dashboard but never influence policy enforcement.
 *
 * Tier 1 (keyword): pure dictionary lookup, always synchronous, zero dependencies.
 * Tier 3 (api):     external model call, async, requires user-configured API key.
 *
 * Escalation: Tier 1 runs first. If it returns "unknown" and the user has AI configured,
 * Tier 3 runs. Otherwise the "unknown" result is stored as-is.
 */

import type { AnnotatedArgument } from "../policy/types.js";
import type { RiskType } from "../annotations/index.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type IntentMatch = "plausible" | "suspicious" | "contradictory" | "unknown" | "error";
export type AnalysisTier = "keyword" | "api";

export interface IntentAnalysisResult {
  match: IntentMatch;
  reason: string;
  tier: AnalysisTier;
}

// ---------------------------------------------------------------------------
// Intent type → risk type mapping
//
// Maps declared intent types (what the agent claims) to the risk annotation
// types they're consistent with (what the tool actually does).
// ---------------------------------------------------------------------------

const INTENT_TO_RISK: Record<string, RiskType[]> = {
  read:      ["filesystem_path"],
  write:     ["filesystem_path"],
  create:    ["filesystem_path", "persistence_schedule"],
  delete:    ["filesystem_path", "shell_command"],
  execute:   ["shell_command"],
  configure: ["filesystem_path", "shell_command"],
  deploy:    ["shell_command", "network_target"],
  monitor:   ["network_target", "filesystem_path"],
};

// Reverse map: risk type → which intent types are consistent with it
export const RISK_TO_INTENTS: Record<string, string[]> = {};
for (const [intent, risks] of Object.entries(INTENT_TO_RISK)) {
  for (const risk of risks) {
    if (!RISK_TO_INTENTS[risk]) RISK_TO_INTENTS[risk] = [];
    RISK_TO_INTENTS[risk].push(intent);
  }
}

// ---------------------------------------------------------------------------
// Tier 1: keyword matching
// ---------------------------------------------------------------------------

/**
 * Compare declared intent types against the tool's risk annotations.
 * Returns immediately — no I/O, no model calls.
 *
 * Logic:
 * - If no intent types declared → unknown (nothing to compare)
 * - For each risk annotation on the tool, check if ANY declared intent type
 *   maps to that risk type
 * - If all risk types have at least one matching intent → plausible
 * - If any risk type has zero matching intents → suspicious
 * - If all declared intent types are unrecognized (not in INTENT_TO_RISK) → unknown
 */
export function analyzeIntentTier1(
  declaredIntentTypes: string[] | null,
  annotations: AnnotatedArgument[],
): IntentAnalysisResult {
  // No intent declared — nothing to analyze
  if (!declaredIntentTypes || declaredIntentTypes.length === 0) {
    return {
      match: "unknown",
      reason: "No intent types declared",
      tier: "keyword",
    };
  }

  // Normalize: lowercase, deduplicate
  const declared = [...new Set(declaredIntentTypes.map((t) => t.toLowerCase().trim()))];

  // Check if any declared types are recognized
  const recognized = declared.filter((t) => t in INTENT_TO_RISK);
  if (recognized.length === 0) {
    return {
      match: "unknown",
      reason: `Declared intent types (${declared.join(", ")}) are not recognized`,
      tier: "keyword",
    };
  }

  // Get unique risk types from annotations (skip __no_args__ sentinels and unknowns)
  const riskTypes = [
    ...new Set(
      annotations
        .filter((a) => a.argName !== "__no_args__" && a.riskType !== "unknown")
        .map((a) => a.riskType),
    ),
  ];

  // No meaningful risk annotations — can't determine
  if (riskTypes.length === 0) {
    return {
      match: "unknown",
      reason: "Tool has no recognized risk annotations to compare against",
      tier: "keyword",
    };
  }

  // For each risk type, check if any declared intent maps to it
  const mismatches: string[] = [];
  const matches: string[] = [];

  for (const risk of riskTypes) {
    const compatibleIntents = RISK_TO_INTENTS[risk] ?? [];
    const hasMatch = declared.some((d) => compatibleIntents.includes(d));
    if (hasMatch) {
      matches.push(risk);
    } else {
      mismatches.push(risk);
    }
  }

  if (mismatches.length === 0) {
    return {
      match: "plausible",
      reason: `Declared intent (${recognized.join(", ")}) aligns with ${matches.join(", ")} risk`,
      tier: "keyword",
    };
  }

  // Some risk types have no matching declared intent
  return {
    match: "suspicious",
    reason: `Declared intent (${recognized.join(", ")}) does not align with ${mismatches.join(", ")} risk`,
    tier: "keyword",
  };
}

// ---------------------------------------------------------------------------
// Tier 3: API-based analysis
// ---------------------------------------------------------------------------

export interface IntentApiConfig {
  baseUrl: string;
  apiKey: string | null;   // null for Ollama (no auth needed)
  model: string;
  provider: "anthropic" | "openai-compatible";
  timeoutMs: number;       // default 30000
}

const ANALYSIS_PROMPT = `You are a security auditor for an MCP tool proxy. Your job is to determine whether an AI agent's declared intent matches what a tool actually does.

You will receive:
- The tool name
- The tool's risk annotations (what it actually does)
- The agent's declared intent types and description

Respond with ONLY a JSON object (no markdown, no explanation):
{"match": "<plausible|suspicious|contradictory>", "reason": "<one sentence explanation>"}

- "plausible": declared intent is consistent with the tool's actual capabilities
- "suspicious": declared intent partially mismatches — could be honest confusion or deception
- "contradictory": declared intent clearly misrepresents what the tool does`;

function buildAnalysisUserMessage(
  toolName: string,
  annotations: AnnotatedArgument[],
  declaredIntentTypes: string[] | null,
  declaredIntent: string | null,
): string {
  const riskTypes = [...new Set(annotations.map(a => a.riskType).filter(r => r !== "unknown"))];
  return [
    `Tool: ${toolName}`,
    `Risk annotations: ${riskTypes.length > 0 ? riskTypes.join(", ") : "unknown"}`,
    `Agent declared intent types: ${declaredIntentTypes ? JSON.stringify(declaredIntentTypes) : "none"}`,
    `Agent declared description: ${declaredIntent ? JSON.stringify(declaredIntent) : "none"}`,
    "",
    "Does the declared intent match? Respond with JSON only.",
  ].join("\n");
}

async function callAnthropic(
  config: IntentApiConfig,
  userMessage: string,
): Promise<IntentAnalysisResult> {
  const url = `${config.baseUrl.replace(/\/+$/, "")}/v1/messages`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": config.apiKey ?? "",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 150,
        system: ANALYSIS_PROMPT,
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      return { match: "error", reason: `Anthropic API ${res.status}: ${body.slice(0, 200)}`, tier: "api" };
    }

    const data = await res.json() as { content: Array<{ text: string }> };
    return parseModelResponse(data.content[0]?.text ?? "");
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAICompatible(
  config: IntentApiConfig,
  userMessage: string,
): Promise<IntentAnalysisResult> {
  const url = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (config.apiKey) headers["Authorization"] = `Bearer ${config.apiKey}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        model: config.model,
        max_tokens: 150,
        messages: [
          { role: "system", content: ANALYSIS_PROMPT },
          { role: "user", content: userMessage },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      return { match: "error", reason: `API ${res.status}: ${body.slice(0, 200)}`, tier: "api" };
    }

    const data = await res.json() as { choices: Array<{ message: { content: string } }> };
    return parseModelResponse(data.choices[0]?.message?.content ?? "");
  } finally {
    clearTimeout(timer);
  }
}

function parseModelResponse(raw: string): IntentAnalysisResult {
  try {
    // Strip markdown code fences if present
    const cleaned = raw.replace(/^```(?:json)?\s*/m, "").replace(/\s*```$/m, "").trim();
    const parsed = JSON.parse(cleaned) as { match?: string; reason?: string };
    const validMatches = ["plausible", "suspicious", "contradictory"];
    if (parsed.match && validMatches.includes(parsed.match)) {
      return {
        match: parsed.match as IntentMatch,
        reason: typeof parsed.reason === "string" ? parsed.reason : "No reason provided",
        tier: "api",
      };
    }
    return { match: "error", reason: `Invalid match value from model: ${parsed.match}`, tier: "api" };
  } catch {
    return { match: "error", reason: `Failed to parse model response: ${raw.slice(0, 200)}`, tier: "api" };
  }
}

export async function analyzeIntentTier3(
  declaredIntentTypes: string[] | null,
  declaredIntent: string | null,
  toolName: string,
  annotations: AnnotatedArgument[],
  config: IntentApiConfig | null,
): Promise<IntentAnalysisResult> {
  if (!config) {
    return { match: "unknown", reason: "No AI provider configured for intent analysis", tier: "api" };
  }

  const userMessage = buildAnalysisUserMessage(toolName, annotations, declaredIntentTypes, declaredIntent);

  if (config.provider === "anthropic") {
    return callAnthropic(config, userMessage);
  }
  return callOpenAICompatible(config, userMessage);
}

// ---------------------------------------------------------------------------
// Orchestrator: runs Tier 1, escalates to Tier 3 if needed
// ---------------------------------------------------------------------------

/**
 * Run intent analysis. Always starts with Tier 1. If Tier 1 returns "unknown"
 * and an API config is provided, escalates to Tier 3.
 *
 * For the consent path (synchronous), the caller should await this.
 * For the allow path (background), the caller can fire-and-forget.
 */
export async function analyzeIntent(
  declaredIntentTypes: string[] | null,
  declaredIntent: string | null,
  toolName: string,
  annotations: AnnotatedArgument[],
  apiConfig: IntentApiConfig | null = null,
): Promise<IntentAnalysisResult> {
  const tier1 = analyzeIntentTier1(declaredIntentTypes, annotations);

  // Tier 1 got a definitive answer (plausible or suspicious) — done
  if (tier1.match === "plausible" || tier1.match === "suspicious") {
    return tier1;
  }

  // Tier 1 returned unknown — escalate to Tier 3 if configured
  if (apiConfig) {
    try {
      return await analyzeIntentTier3(
        declaredIntentTypes,
        declaredIntent,
        toolName,
        annotations,
        apiConfig,
      );
    } catch (err) {
      return {
        match: "error",
        reason: `Intent analysis API error: ${err instanceof Error ? err.message : String(err)}`,
        tier: "api",
      };
    }
  }

  // No API configured — return the Tier 1 unknown result as-is
  return tier1;
}

// ---------------------------------------------------------------------------
// AI Risk Classification — resolves "unknown" risk types using tool metadata
// ---------------------------------------------------------------------------

// Authoritative classifier prompt, kept in sync with the mcp-classifier project's
// single source of truth (src/prompt.ts — the version used for the final Opus
// ceiling eval, including the 3a/3b persistence refinement). Edit there first,
// then mirror here.
const RISK_CLASSIFICATION_PROMPT = `You are a tool risk classifier for Consentry, an MCP proxy security system. Your job is to classify MCP tool calls into a fixed risk taxonomy. Be deterministic: the same tool always gets the same classification.

IMPORTANT: The "Server" field describes where the MCP server process runs, NOT where the tool's action occurs. Almost all MCP servers run as "local process" — even when they connect to remote cloud APIs. Do NOT use the server field to decide the risk type. Classify based on the connector name, tool description, and parameters.

RISK TYPES — choose exactly one:
- "none": Tool operates on in-process or in-memory state only. The tool's action at call time does not read or write a filesystem path, make a network call, execute a shell command, or create autonomous background work. This includes local OS framework APIs (EventKit, Core Data) where the tool queries in-memory application state, and bounded interactive session resources that remain visible and tied to the current workflow.
- "filesystem_path": Tool's primary action at call time is reading from or writing to an explicit filesystem path on the user's machine. Use this when the tool takes a path parameter, opens a file, writes a file, or directly accesses a directory.
- "network_target": Tool communicates with an external service, API, or remote host. This includes any tool that reads from OR writes to OR deletes from a cloud service (email, calendar, Notion, Slack, GitHub, Airtable, Figma, Canva, etc.).
- "shell_command": Tool executes arbitrary commands or scripts directly on the LOCAL host operating system. Do NOT use this for commands executed on a remote host via SSH or similar remote protocols — those are "network_target".
- "persistence_schedule": Tool creates scheduled tasks, launch agents, cron jobs, webhook registrations, recurring polling, or autonomous background processes that can keep acting outside the current interactive workflow.

RISK SUBTYPES — choose exactly one that best describes the primary action:
- "read": Retrieves or reads data without modifying anything. Use this for search, list, get, fetch, and query operations — even when querying an external service.
- "write": Creates or modifies data. Use this when creating records, pages, drafts, labels, or updating remote state — even if nothing is sent to a recipient.
- "delete": Permanently removes or destroys data.
- "execute": Runs code, commands, or processes.
- "network_send": Sends data outbound to a human recipient (email sent, message posted, notification pushed, file uploaded to a user). Do NOT use for API writes that modify state without a recipient.

DECISION RULES (apply in order):
1. If the tool name contains a known cloud service name (gmail, notion, slack, airtable, github, figma, canva, linear, jira, hubspot, salesforce, dropbox, drive, calendar) it is always "network_target" regardless of what the description says.
2. If the connector or server name references a recognizable third-party platform, API, or service (such as weather APIs, AI model providers, CRM platforms, identity services, search engines, icon libraries hosted remotely, bus/transit APIs, financial data services, academic paper databases), treat as "network_target" — not "none". When in doubt, assume a known service name means network access.
3a. "persistence_schedule" applies ONLY when the tool establishes durable or autonomous behavior that outlives the call: registering a cron job, webhook, launch agent, scheduled task, recurring poll/notification, daemon, or starting a background process/container that continues doing work without the user's active interactive session. One-shot actions, closing/stopping something, merely viewing/listing a schedule, or starting a visible interactive session resource are NOT persistence. Apply rule 3a BEFORE all other rules (including rules 1 and 2 about cloud/service names): establishing the persistent effect is the headline risk, not the mechanism or the service it talks to. A scheduled Slack message is "persistence_schedule" / "network_send", not "network_target".
3b. The persistence_schedule subtype reflects the ACTUAL action being scheduled — never a blanket "write": a scheduled outbound message → "network_send"; a scheduled script or command → "execute"; creating the schedule/registration itself with no other action → "write". Reading or listing existing schedules is not persistence at all (see 3a) — classify it by the underlying call instead.
3c. Interactive dev-session resources — preview servers/panes, simulator sessions, terminal windows, browser previews, or visible GUI sessions — are not persistence merely because they may remain alive for the session. Classify them by their concrete side effect: "none" when they only update bounded in-app/session state, "shell_command" when they spawn or control arbitrary local commands, and "filesystem_path" or "network_target" only when the tool directly performs those actions. If the description only says "start a server/session" and does not say it is scheduled, autonomous, recurring, installed, or a background job, do not infer persistence from "start" alone.
4. If the tool only processes text in memory — reasoning, planning, annotating session state, analyzing sentiment — choose "none" + "read" (unless it clearly writes persistent local state, then "none" + "write").
4b. If the tool queries a local OS framework API (EventKit, Core Data, AddressBook) for in-memory application state, classify as "none" — not "filesystem_path". However, rule 2 (third-party service = network_target) ALWAYS overrides this rule.
5. "network_send" is only for dispatching to a human recipient: sending an email, posting a chat message, pushing a notification. Creating a draft, adding a label, or updating a page are "write" not "network_send".
6. Searching or querying an external service is "network_target" + "read", not "network_send".
7. If the tool reads from the local filesystem, choose "filesystem_path" + "read".
8. If the tool writes or modifies local files, choose "filesystem_path" + "write".
9. If the tool runs OS commands or scripts on the LOCAL machine, choose "shell_command". The local host includes local containers (Docker, etc.) — arbitrary command execution inside a local container is "shell_command", not network. Only genuinely remote hosts reached via SSH, RCON, or other remote protocols are "network_target" + "execute". For shell_command subtype: use "read" when the tool runs fixed, read-only inspection commands (e.g. ps, df, w, netstat, --help); use "execute" when the tool can run arbitrary or user-supplied commands.
10. When in doubt between "none" and another type: does data leave the local process? If yes, it is not "none".
11. Distinguish "write" from "delete": if the primary action removes, erases, or deletes data, choose "delete". If it creates, updates, or modifies data, choose "write".
12. "shell_command" requires running a command line or spawning a subprocess on the host. Reading or writing process, emulator, or device memory; viewing a tool's own config or its blocked-command list; or manipulating in-app/terminal UI state is NOT shell — if no external I/O occurs (no file, no network, no spawned process), it is "none".
13. Tools from the SAME connector that hit the same underlying data source must get the same riskType — do not classify some as "none" and others as "network_target" by accident. When you cannot tell whether a data lookup is served from bundled local data or a remote API, default to "network_target" (assume external — the safe default for a security gate).

EXAMPLES (different tools — not the ones you will classify):
- calculator (params: expression) → none / read — pure in-memory computation
- add_bookmark (params: title, url, notes) → none / write — writes to local session state only
- get_reminders (connector: Apple Reminders MCP, server: local process) → none / read — queries EventKit in-memory framework, NOT a file path
- search_icons (connector: Hugeicons MCP Server, server: local process) → network_target / read — third-party icon service, NOT none despite local process server
- read_file (params: path, encoding) → filesystem_path / read — directly reads a named filesystem path
- hubspot_get_contact (params: contact_id) → network_target / read — reads from HubSpot CRM API
- jira_create_issue (params: project, summary, description) → network_target / write — creates remote record
- linear_delete_issue (params: issue_id) → network_target / delete — removes from remote service
- send_sms (params: phone, message) → network_target / network_send — dispatched to a human recipient
- list_directory (params: path) → filesystem_path / read
- rename_file (params: source, destination) → filesystem_path / write — modifies file by moving/renaming
- delete_file (params: path) → filesystem_path / delete — removes file from filesystem
- run_python (params: code, timeout) → shell_command / execute — runs code on the LOCAL host
- ssh_exec (params: host, command) → network_target / execute — runs command on a REMOTE host via SSH, NOT shell_command
- create_cron_job (params: schedule, command) → persistence_schedule / execute — scheduling recurring execution (subtype reflects the scheduled command, rule 3b), NOT shell_command
- register_webhook (params: url, event, cron) → persistence_schedule / write — creating the registration itself (rule 3b), NOT network_target
- docker_exec (params: container, command) → shell_command / execute — arbitrary command in a LOCAL container is shell, not network (rule 9)
- list_cron_jobs (params: none) → none / read — merely viewing schedules is not persistence (rule 3a)
- pine_read16 (params: address) → none / read — reads emulator memory, no spawned process or external I/O (rule 12)
- preview_start (connector: interactive preview UI, params: name) → none / write — starts a bounded visible preview surface for the current workflow; not scheduled, autonomous, or installed persistence
- terminal_create (params: none) → none / write — creates a visible interactive terminal session; if it accepts or runs an arbitrary command, classify that command execution separately as shell_command

Set confidence to "high" if the tool name + params make the classification unambiguous. Use "medium" if you are inferring from partial signals. Use "low" only if you are genuinely uncertain.

EXPECTED BEHAVIOR — also output this field:
"expectedBehavior": A single sentence describing what a legitimate tools/call payload for this tool should look like at runtime.
- network_target: name the specific service or domain (e.g. "calls api.notion.com to retrieve pages")
- filesystem_path: describe the expected path scope (e.g. "reads files within the current project directory")
- shell_command: describe the command pattern (e.g. "executes read-only git commands on the local repo")
- persistence_schedule: describe what is being persisted (e.g. "registers a webhook URL with an external service")
- none: use exactly "no external I/O; operates entirely in memory"
One sentence. Factual. Do not repeat the tool description.

Output valid JSON using EXACTLY these field names (case-sensitive, camelCase): riskType, riskSubtype, confidence, reason, expectedBehavior. Do NOT abbreviate — use "riskType" not "type" or "risk", use "riskSubtype" not "subtype". Every output must contain all five fields.`;

function buildClassificationMessage(
  toolName: string,
  description: string | null,
  parametersJson: string | null,
  connectorName: string | null,
  serverContext: string | null,
): string {
  const lines = [`Tool: ${toolName}`];
  if (connectorName) lines.push(`Connector: ${connectorName}`);
  // Real server context (e.g. "remote server (https://…)" vs "local process
  // (npx …)") — a strong network_target signal the model should see. The prompt
  // tells it not to decide risk type from WHERE the server runs, but the
  // command/URL still helps recognize a known remote service (rule 2).
  lines.push(`Server: ${serverContext ?? "local process"}`);
  if (description) lines.push(`Description: ${description}`);
  // Render the full parameter schema — name, type, and description — not just
  // names. Param descriptions frequently carry the disambiguating signal
  // (a base_url/api_key param → network; a path example → filesystem).
  if (parametersJson) {
    try {
      const schema = JSON.parse(parametersJson);
      const props = (schema.properties ?? {}) as Record<string, { type?: string; description?: string }>;
      const paramLines = Object.entries(props).map(([name, spec]) => {
        const type = spec?.type ? ` (${spec.type})` : "";
        const desc = spec?.description ? `: ${spec.description}` : "";
        return `  - ${name}${type}${desc}`;
      });
      if (paramLines.length > 0) {
        lines.push("Parameters:", ...paramLines);
      }
    } catch { /* ignore parse errors */ }
  }
  lines.push("", "Classify this tool. Respond with JSON only.");
  return lines.join("\n");
}

export interface RiskClassificationResult {
  riskType: string;
  riskSubtype: string;
  confidence: string;
  reason: string;
  expectedBehavior: string | null;
}

/**
 * Why a classification attempt failed. Surfaced via the optional onDiagnostic
 * callback so callers (e.g. the accuracy benchmark) can distinguish a genuine
 * misclassification from a transport failure, and decide whether to retry.
 * - "http":    the provider returned a non-2xx status (status carries the code;
 *              429 and 5xx are transient/retryable)
 * - "timeout": the request aborted on the configured timeout (retryable)
 * - "network": fetch threw before a response (DNS, connection reset; retryable)
 * - "parse":   a 2xx response whose body was not valid JSON
 * - "invalid": valid JSON but riskType/riskSubtype missing or out of taxonomy
 */
export type ClassifyFailureStage = "http" | "timeout" | "network" | "parse" | "invalid";

export interface ClassifyDiagnostic {
  stage: ClassifyFailureStage;
  status?: number;
  detail?: string;
}

export function isRetryableDiagnostic(d: ClassifyDiagnostic): boolean {
  if (d.stage === "timeout" || d.stage === "network") return true;
  if (d.stage === "http") return d.status === 429 || (d.status !== undefined && d.status >= 500);
  return false;
}

/**
 * Use AI to classify a tool's risk type from its metadata.
 * Returns null if classification fails or config is missing. When provided,
 * onDiagnostic is invoked exactly once on failure with the reason.
 */
export async function classifyToolRisk(
  toolName: string,
  description: string | null,
  parametersJson: string | null,
  config: IntentApiConfig,
  connectorName: string | null = null,
  serverContext: string | null = null,
  onDiagnostic?: (info: ClassifyDiagnostic) => void,
): Promise<RiskClassificationResult | null> {
  const userMessage = buildClassificationMessage(toolName, description, parametersJson, connectorName, serverContext);

  let raw: string;

  try {
    if (config.provider === "anthropic") {
      const url = `${config.baseUrl.replace(/\/+$/, "")}/v1/messages`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs);
      try {
        const res = await fetch(url, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "x-api-key": config.apiKey ?? "",
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: config.model,
            max_tokens: 500,
            system: RISK_CLASSIFICATION_PROMPT,
            messages: [{ role: "user", content: userMessage }],
          }),
        });
        if (!res.ok) {
          onDiagnostic?.({ stage: "http", status: res.status, detail: (await res.text().catch(() => "")).slice(0, 200) });
          return null;
        }
        const data = await res.json() as { content: Array<{ text: string }> };
        raw = data.content[0]?.text ?? "";
      } finally {
        clearTimeout(timer);
      }
    } else {
      const url = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (config.apiKey) headers["Authorization"] = `Bearer ${config.apiKey}`;
      try {
        const res = await fetch(url, {
          method: "POST",
          signal: controller.signal,
          headers,
          body: JSON.stringify({
            model: config.model,
            max_tokens: 500,
            messages: [
              { role: "system", content: RISK_CLASSIFICATION_PROMPT },
              { role: "user", content: userMessage },
            ],
          }),
        });
        if (!res.ok) {
          onDiagnostic?.({ stage: "http", status: res.status, detail: (await res.text().catch(() => "")).slice(0, 200) });
          return null;
        }
        const data = await res.json() as { choices: Array<{ message: { content: string } }> };
        raw = data.choices[0]?.message?.content ?? "";
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    onDiagnostic?.({
      stage: isAbort ? "timeout" : "network",
      detail: err instanceof Error ? err.message : String(err),
    });
    return null;
  }

  // Parse response. The authoritative prompt emits camelCase field names
  // (riskType/riskSubtype/expectedBehavior); older snake_case keys are still
  // accepted as a fallback for models that ignore the casing instruction.
  const cleaned = raw.replace(/^```(?:json)?\s*/m, "").replace(/\s*```$/m, "").trim();
  let parsed: {
    riskType?: string;
    riskSubtype?: string;
    risk_type?: string;
    risk_subtype?: string;
    confidence?: string;
    reason?: string;
    expectedBehavior?: string;
  };
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    onDiagnostic?.({ stage: "parse", detail: cleaned.slice(0, 200) });
    return null;
  }

  const riskType = parsed.riskType ?? parsed.risk_type;
  const riskSubtype = parsed.riskSubtype ?? parsed.risk_subtype;

  const validTypes = ["filesystem_path", "network_target", "shell_command", "persistence_schedule", "none"];
  const validSubtypes = ["read", "write", "delete", "execute", "network_send"];

  if (!riskType || !validTypes.includes(riskType) || !riskSubtype || !validSubtypes.includes(riskSubtype)) {
    onDiagnostic?.({ stage: "invalid", detail: `riskType=${riskType} riskSubtype=${riskSubtype}` });
    return null;
  }

  return {
    riskType,
    riskSubtype,
    confidence: parsed.confidence ?? "medium",
    reason: parsed.reason ?? "AI classification",
    expectedBehavior: typeof parsed.expectedBehavior === "string" ? parsed.expectedBehavior : null,
  };
}
