// ---------------------------------------------------------------------------
// Loop detector hook — blocks a tool call if the exact same call (same tool,
// same arguments) has been made too many times within a short window.
//
// This catches a stuck LLM retrying an identical call repeatedly, which is a
// different failure mode from the rate limiter (which measures call volume
// regardless of arguments).
//
// State is in-memory. Resets on proxy restart — windows are short (default
// 10s) so this is not a meaningful bypass.
// ---------------------------------------------------------------------------

import type { PreForwardHook } from "./index.js";
import type { LoopDetectorConfig } from "./config.js";
import { hashToolArgs } from "../utils/index.js";

const DEFAULTS: Omit<LoopDetectorConfig, "enabled"> = {
  windowMs: 10_000, // 10 seconds
  maxIdenticalCalls: 3,
};

export function createLoopDetectorHook(
  cfg: Partial<LoopDetectorConfig>,
): PreForwardHook {
  const windowMs = Math.max(cfg.windowMs ?? DEFAULTS.windowMs, 1_000);                 // min 1s
  const maxIdenticalCalls = Math.max(cfg.maxIdenticalCalls ?? DEFAULTS.maxIdenticalCalls, 1);  // min 1

  // `${toolName}:${argsHash}` → timestamps of recent identical calls
  const callLog = new Map<string, number[]>();
  let lastSweep = Date.now();

  return ({ toolName, toolArgs }) => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const key = `${toolName}:${hashToolArgs(toolArgs)}`;

    // Periodic sweep: purge stale keys every 10 windows to prevent unbounded growth
    if (now - lastSweep > windowMs * 10) {
      for (const [k, timestamps] of callLog) {
        const live = timestamps.filter((t) => t > cutoff);
        if (live.length === 0) callLog.delete(k);
        else callLog.set(k, live);
      }
      lastSweep = now;
    }

    const recent = (callLog.get(key) ?? []).filter((t) => t > cutoff);
    recent.push(now);
    callLog.set(key, recent);

    if (recent.length > maxIdenticalCalls) {
      const windowSec = Math.round(windowMs / 1000);
      return {
        proceed: false,
        reason:
          `Loop detected: identical "${toolName}" call made ${recent.length} times ` +
          `in ${windowSec}s (max ${maxIdenticalCalls}). ` +
          `Do not retry with the same arguments.`,
      };
    }

    return { proceed: true };
  };
}
