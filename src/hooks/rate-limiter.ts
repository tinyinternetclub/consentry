// ---------------------------------------------------------------------------
// Rate limiter hook — blocks a tool call if it has been called too many times
// within a rolling time window.
//
// State is in-memory and per-tool. Resets on proxy restart, which is
// acceptable — this is a safety valve, not a security control.
// ---------------------------------------------------------------------------

import type { PreForwardHook } from "./index.js";
import type { RateLimiterConfig } from "./config.js";

const DEFAULTS: Omit<RateLimiterConfig, "enabled"> = {
  windowMs: 60_000, // 1 minute
  maxCalls: 50,
};

export function createRateLimiterHook(
  cfg: Partial<RateLimiterConfig>,
): PreForwardHook {
  const windowMs = Math.max(cfg.windowMs ?? DEFAULTS.windowMs, 1_000);   // min 1s
  const maxCalls = Math.max(cfg.maxCalls ?? DEFAULTS.maxCalls, 1);       // min 1

  // toolName → timestamps of recent calls within the window
  const callLog = new Map<string, number[]>();
  let lastSweep = Date.now();

  return ({ toolName }) => {
    const now = Date.now();
    const cutoff = now - windowMs;

    // Periodic sweep: purge stale keys every 10 windows to prevent unbounded growth
    if (now - lastSweep > windowMs * 10) {
      for (const [key, timestamps] of callLog) {
        const live = timestamps.filter((t) => t > cutoff);
        if (live.length === 0) callLog.delete(key);
        else callLog.set(key, live);
      }
      lastSweep = now;
    }

    // Drop timestamps outside the window, then record this call
    const recent = (callLog.get(toolName) ?? []).filter((t) => t > cutoff);
    recent.push(now);
    callLog.set(toolName, recent);

    if (recent.length > maxCalls) {
      const windowSec = Math.round(windowMs / 1000);
      return {
        proceed: false,
        reason:
          `Rate limit exceeded: "${toolName}" called ${recent.length} times ` +
          `in the last ${windowSec}s (max ${maxCalls}). Wait before retrying.`,
      };
    }

    return { proceed: true };
  };
}
