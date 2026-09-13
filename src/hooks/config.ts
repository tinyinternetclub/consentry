// ---------------------------------------------------------------------------
// Consentry config — ~/.consentry/config.json
//
// This is Consentry's own settings file, separate from Claude Desktop's
// claude_desktop_config.json. It holds user preferences for optional features
// like hooks. The dashboard will read and write this file. If it doesn't
// exist, all features are disabled by default.
// ---------------------------------------------------------------------------

import fs from "fs";
import os from "os";
import path from "path";

export const CONSENTRY_CONFIG_PATH = path.join(
  os.homedir(),
  ".consentry",
  "config.json",
);

// ─── Hook config shapes ────────────────────────────────────────────────────

export interface RateLimiterConfig {
  enabled: boolean;
  /** Rolling window duration in milliseconds. Default: 60000 (1 min) */
  windowMs: number;
  /** Max calls per tool within the window. Default: 50 */
  maxCalls: number;
}

export interface LoopDetectorConfig {
  enabled: boolean;
  /** Window in milliseconds to look for repeated identical calls. Default: 10000 (10s) */
  windowMs: number;
  /** Max times the same call (tool + args) can be made within the window. Default: 3 */
  maxIdenticalCalls: number;
}

export interface SessionBudgetConfig {
  enabled: boolean;
  /** Hard cap on total tool calls per session. Default: 200 */
  maxCallsPerSession: number;
}

export interface AuditWebhookConfig {
  enabled: boolean;
  /** URL to POST tool call events to before forwarding */
  url: string;
  /** Optional HTTP headers (e.g. Authorization) */
  headers?: Record<string, string>;
}

export interface DryRunConfig {
  enabled: boolean;
}

export interface HooksConfig {
  rateLimiter?: Partial<RateLimiterConfig>;
  loopDetector?: Partial<LoopDetectorConfig>;
  sessionBudget?: Partial<SessionBudgetConfig>;
  auditWebhook?: Partial<AuditWebhookConfig>;
  dryRun?: Partial<DryRunConfig>;
}

// ─── Intent analysis config ──────────────────────────────────────────────

export interface IntentAnalysisConfig {
  /** "anthropic" uses @anthropic-ai/sdk; anything else uses OpenAI-compatible /chat/completions */
  provider: "anthropic" | "openai-compatible";
  /** Provider base URL, e.g. "https://api.anthropic.com" or "http://localhost:11434/v1" */
  baseUrl: string;
  /** API key — null/omitted for providers that don't need one (e.g. Ollama) */
  apiKey?: string | null;
  /** Model name — freeform, provider-specific */
  model: string;
  /** Timeout in milliseconds for API calls. Default: 30000 */
  timeoutMs?: number;
}

export interface OnboardingConfig {
  completed: boolean;
  completedAt?: string;
}

export interface PauseConfig {
  /** ISO timestamp. While in the future, Consentry forwards calls without policy/consent enforcement. */
  until?: string | null;
}

export interface ConsentryConfig {
  hooks?: HooksConfig;
  intentAnalysis?: IntentAnalysisConfig;
  autoWrap?: boolean;
  onboarding?: OnboardingConfig;
  pause?: PauseConfig;
}

// ─── Reader / Writer ──────────────────────────────────────────────────────

export function loadConsentryConfig(): ConsentryConfig {
  try {
    if (!fs.existsSync(CONSENTRY_CONFIG_PATH)) return {};
    return JSON.parse(
      fs.readFileSync(CONSENTRY_CONFIG_PATH, "utf8"),
    ) as ConsentryConfig;
  } catch (err) {
    process.stderr.write(
      `[consentry] failed to load config (${CONSENTRY_CONFIG_PATH}): ${err}\n`,
    );
    return {};
  }
}

export function saveConsentryConfig(config: ConsentryConfig): void {
  const dir = path.dirname(CONSENTRY_CONFIG_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${CONSENTRY_CONFIG_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, CONSENTRY_CONFIG_PATH);
}
