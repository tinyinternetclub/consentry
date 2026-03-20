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
// Tier 3: API-based analysis (placeholder — wired up in a later step)
// ---------------------------------------------------------------------------

export interface IntentApiConfig {
  baseUrl: string;
  apiKey: string | null;   // null for Ollama (no auth needed)
  model: string;
  provider: "anthropic" | "openai-compatible";
  timeoutMs: number;       // default 30000
}

/**
 * Evaluate intent using an external model. Async — makes an HTTP call.
 * Returns an IntentAnalysisResult with tier="api".
 *
 * This is a stub that will be fully implemented when the config UI exists.
 * For now it returns "unknown" with a reason indicating no API is configured.
 */
export async function analyzeIntentTier3(
  _declaredIntentTypes: string[] | null,
  _declaredIntent: string | null,
  _toolName: string,
  _annotations: AnnotatedArgument[],
  _config: IntentApiConfig | null,
): Promise<IntentAnalysisResult> {
  if (!_config) {
    return {
      match: "unknown",
      reason: "No AI provider configured for intent analysis",
      tier: "api",
    };
  }

  // TODO: Implement API call with timeout, error handling, retry for consent path
  // For now, return unknown
  return {
    match: "unknown",
    reason: "API-based intent analysis not yet implemented",
    tier: "api",
  };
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
