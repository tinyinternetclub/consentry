// ---------------------------------------------------------------------------
// Hook loader — reads ~/.consentry/config.json and registers the enabled
// built-in hooks. Called once at proxy startup.
//
// Registration order matters:
//   1. dry-run    — if active, short-circuits everything (no point checking others)
//   2. session-budget — global cap; checked before per-tool limits
//   3. rate-limiter   — per-tool call volume
//   4. loop-detector  — per-tool identical-call detection
//   5. audit-webhook  — always proceeds; runs last so it only fires on calls
//                       that passed all blocking hooks
// ---------------------------------------------------------------------------

import { loadConsentryConfig } from "./config.js";
import { registerPreForwardHook, clearHooks } from "./index.js";
import { createDryRunHook } from "./dry-run.js";
import { createSessionBudgetHook } from "./session-budget.js";
import type { SessionBudgetController } from "./session-budget.js";
import { createRateLimiterHook } from "./rate-limiter.js";
import { createLoopDetectorHook } from "./loop-detector.js";
import { createAuditWebhookHook } from "./audit-webhook.js";

// Holds a reference to the active session budget controller so the REST API
// and CLI can query status and extend the budget. Null if the hook isn't enabled.
let sessionBudgetController: SessionBudgetController | null = null;

export function getSessionBudgetController(): SessionBudgetController | null {
  return sessionBudgetController;
}

export function loadHooks(): void {
  // Clear any previously registered hooks so calling loadHooks() twice
  // (e.g. in tests, or if config changes) doesn't double-register
  clearHooks();
  sessionBudgetController = null;

  const config = loadConsentryConfig();
  const hooks = config.hooks ?? {};
  let count = 0;

  if (hooks.dryRun?.enabled) {
    registerPreForwardHook(createDryRunHook());
    process.stderr.write("[consentry] hook loaded: dry-run\n");
    count++;
  }

  if (hooks.sessionBudget?.enabled) {
    const controller = createSessionBudgetHook(hooks.sessionBudget);
    sessionBudgetController = controller;
    registerPreForwardHook(controller.hook);
    process.stderr.write(
      `[consentry] hook loaded: session-budget (max ${hooks.sessionBudget.maxCallsPerSession ?? 200}/session)\n`,
    );
    count++;
  }

  if (hooks.rateLimiter?.enabled) {
    registerPreForwardHook(createRateLimiterHook(hooks.rateLimiter));
    process.stderr.write(
      `[consentry] hook loaded: rate-limiter (max ${hooks.rateLimiter.maxCalls ?? 50} calls/${Math.round((hooks.rateLimiter.windowMs ?? 60_000) / 1000)}s)\n`,
    );
    count++;
  }

  if (hooks.loopDetector?.enabled) {
    registerPreForwardHook(createLoopDetectorHook(hooks.loopDetector));
    process.stderr.write(
      `[consentry] hook loaded: loop-detector (max ${hooks.loopDetector.maxIdenticalCalls ?? 3} identical calls/${Math.round((hooks.loopDetector.windowMs ?? 10_000) / 1000)}s)\n`,
    );
    count++;
  }

  if (hooks.auditWebhook?.enabled) {
    registerPreForwardHook(createAuditWebhookHook(hooks.auditWebhook));
    process.stderr.write(
      `[consentry] hook loaded: audit-webhook → ${hooks.auditWebhook.url ?? "(no url)"}\n`,
    );
    count++;
  }

  if (count === 0) {
    process.stderr.write("[consentry] no hooks configured\n");
  }
}
