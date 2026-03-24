// ---------------------------------------------------------------------------
// Session budget hook — enforces a cap on total tool calls per session.
//
// Behavior:
//   - 80% threshold: logs a warning to stderr (once)
//   - 90% threshold: logs a stronger warning to stderr (once)
//   - 100%: hard block — returns proceed: false with a clear, actionable message
//
// The budget can be extended mid-session via the REST API or CLI. Extensions
// bump the in-memory ceiling only — the permanent config value is untouched.
// On proxy restart (new session), the original config value applies.
//
// State is in-memory, keyed by sessionId.
// ---------------------------------------------------------------------------

import type { PreForwardHook } from "./index.js";
import type { SessionBudgetConfig } from "./config.js";

const DEFAULTS: Omit<SessionBudgetConfig, "enabled"> = {
  maxCallsPerSession: 200,
};

// Maximum additional calls a single extend request can add
const MAX_EXTEND_AMOUNT = 500;

export interface SessionBudgetStatus {
  count: number;
  max: number;
  percentage: number;
}

export interface SessionBudgetController {
  hook: PreForwardHook;
  getStatus(sessionId: string | null): SessionBudgetStatus;
  extend(
    sessionId: string | null,
    amount: number,
  ): { ok: true; newMax: number } | { ok: false; error: string };
}

export function createSessionBudgetHook(
  cfg: Partial<SessionBudgetConfig>,
): SessionBudgetController {
  const baseMax = Math.max(
    cfg.maxCallsPerSession ?? DEFAULTS.maxCallsPerSession,
    1, // min 1
  );

  // Per-session state
  const sessionCounts = new Map<string, number>();
  const sessionMaxes = new Map<string, number>(); // tracks extensions
  const warned80 = new Set<string>();
  const warned90 = new Set<string>();

  function keyFor(sessionId: string | null): string {
    return sessionId ?? "__no_session__";
  }

  function maxFor(sessionId: string | null): number {
    return sessionMaxes.get(keyFor(sessionId)) ?? baseMax;
  }

  const hook: PreForwardHook = ({ sessionId }) => {
    const key = keyFor(sessionId);
    const count = (sessionCounts.get(key) ?? 0) + 1;
    sessionCounts.set(key, count);

    const max = maxFor(sessionId);
    const pct = Math.round((count / max) * 100);

    // 80% warning — once per session
    if (pct >= 80 && pct < 90 && !warned80.has(key)) {
      warned80.add(key);
      process.stderr.write(
        `[consentry] ⚠ Session budget: ${count}/${max} tool calls used (${pct}%). ` +
          `Approaching limit.\n`,
      );
    }

    // 90% warning — once per session
    if (pct >= 90 && pct < 100 && !warned90.has(key)) {
      warned90.add(key);
      process.stderr.write(
        `[consentry] ⚠ Session budget: ${count}/${max} tool calls used (${pct}%). ` +
          `Nearly at limit.\n`,
      );
    }

    // Hard block at 100%
    if (count > max) {
      return {
        proceed: false,
        reason:
          `[Session limit reached] You have used ${count} of ${max} tool calls allowed ` +
          `for this session. This is a safety limit you configured in Consentry to ` +
          `prevent excessive AI activity.\n\n` +
          `Tell the user:\n` +
          `- Their Consentry session limit of ${max} tool calls has been reached.\n` +
          `- They can extend the limit by running: consentry budget extend 50\n` +
          `- Or they can extend it from the Consentry dashboard.\n` +
          `- Alternatively, restarting their AI application starts a fresh session.`,
      };
    }

    return { proceed: true };
  };

  function getStatus(sessionId: string | null): SessionBudgetStatus {
    const key = keyFor(sessionId);
    const count = sessionCounts.get(key) ?? 0;
    const max = maxFor(sessionId);
    return {
      count,
      max,
      percentage: max > 0 ? Math.round((count / max) * 100) : 0,
    };
  }

  function extend(
    sessionId: string | null,
    amount: number,
  ): { ok: true; newMax: number } | { ok: false; error: string } {
    // Validate
    if (!Number.isInteger(amount) || amount < 1) {
      return { ok: false, error: "Amount must be a positive integer (minimum 1)." };
    }
    if (amount > MAX_EXTEND_AMOUNT) {
      return {
        ok: false,
        error: `Amount cannot exceed ${MAX_EXTEND_AMOUNT} per extension. ` +
          `You can extend multiple times if needed.`,
      };
    }

    const key = keyFor(sessionId);
    const currentMax = maxFor(sessionId);
    const newMax = currentMax + amount;
    sessionMaxes.set(key, newMax);

    // Reset warning flags so they can fire again at the new thresholds
    warned80.delete(key);
    warned90.delete(key);

    process.stderr.write(
      `[consentry] Session budget extended: ${currentMax} → ${newMax} for session ${key}\n`,
    );

    return { ok: true, newMax };
  }

  return { hook, getStatus, extend };
}
