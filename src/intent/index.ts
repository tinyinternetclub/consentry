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

const RISK_CLASSIFICATION_PROMPT = `You are a security classifier for an MCP (Model Context Protocol) tool proxy. Your job is to classify a tool's risk type based on its name, description, and parameters.

Risk types:
- "filesystem_path": tool reads, writes, or manages files/directories on the local filesystem
- "network_target": tool makes network requests, sends emails, accesses web APIs, or manages cloud resources
- "shell_command": tool executes shell commands, scripts, or spawns processes
- "persistence_schedule": tool creates scheduled tasks, cron jobs, or persistent automation
- "none": tool operates within a sandboxed service (e.g. searching Notion, listing calendar events) with no local filesystem, shell, or arbitrary network access

Risk subtypes (pick the most specific):
- "read": retrieves or searches data without modifying it
- "write": creates or modifies data
- "delete": removes or destroys data
- "execute": runs code, scripts, or commands
- "network_send": sends messages, emails, or notifications to other people

Respond with ONLY a JSON object (no markdown, no explanation):
{"risk_type": "<type>", "risk_subtype": "<subtype>", "confidence": "<high|medium|low>", "reason": "<one sentence>"}`;

function buildClassificationMessage(
  toolName: string,
  description: string | null,
  parametersJson: string | null,
): string {
  const lines = [`Tool name: ${toolName}`];
  if (description) lines.push(`Description: ${description}`);
  if (parametersJson) {
    try {
      const schema = JSON.parse(parametersJson);
      const paramNames = Object.keys(schema.properties ?? {});
      if (paramNames.length > 0) {
        lines.push(`Parameters: ${paramNames.join(", ")}`);
      }
    } catch { /* ignore parse errors */ }
  }
  lines.push("", "Classify this tool's risk type. Respond with JSON only.");
  return lines.join("\n");
}

export interface RiskClassificationResult {
  riskType: string;
  riskSubtype: string;
  confidence: string;
  reason: string;
}

/**
 * Use AI to classify a tool's risk type from its metadata.
 * Returns null if classification fails or config is missing.
 */
export async function classifyToolRisk(
  toolName: string,
  description: string | null,
  parametersJson: string | null,
  config: IntentApiConfig,
): Promise<RiskClassificationResult | null> {
  const userMessage = buildClassificationMessage(toolName, description, parametersJson);

  try {
    let raw: string;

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
            max_tokens: 150,
            system: RISK_CLASSIFICATION_PROMPT,
            messages: [{ role: "user", content: userMessage }],
          }),
        });
        if (!res.ok) return null;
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
            max_tokens: 150,
            messages: [
              { role: "system", content: RISK_CLASSIFICATION_PROMPT },
              { role: "user", content: userMessage },
            ],
          }),
        });
        if (!res.ok) return null;
        const data = await res.json() as { choices: Array<{ message: { content: string } }> };
        raw = data.choices[0]?.message?.content ?? "";
      } finally {
        clearTimeout(timer);
      }
    }

    // Parse response
    const cleaned = raw.replace(/^```(?:json)?\s*/m, "").replace(/\s*```$/m, "").trim();
    const parsed = JSON.parse(cleaned) as {
      risk_type?: string;
      risk_subtype?: string;
      confidence?: string;
      reason?: string;
    };

    const validTypes = ["filesystem_path", "network_target", "shell_command", "persistence_schedule", "none"];
    const validSubtypes = ["read", "write", "delete", "execute", "network_send"];

    if (!parsed.risk_type || !validTypes.includes(parsed.risk_type)) return null;
    if (!parsed.risk_subtype || !validSubtypes.includes(parsed.risk_subtype)) return null;

    return {
      riskType: parsed.risk_type,
      riskSubtype: parsed.risk_subtype,
      confidence: parsed.confidence ?? "medium",
      reason: parsed.reason ?? "AI classification",
    };
  } catch {
    return null;
  }
}
