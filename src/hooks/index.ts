// ---------------------------------------------------------------------------
// Pre-forward hooks — Step 13
//
// A hook is a function that runs just before a tool call is forwarded to the
// underlying MCP server. Each hook receives context about the call and returns
// either { proceed: true } to allow forwarding, or { proceed: false, reason }
// to block it.
//
// Hooks run in registration order. The first hook that returns proceed: false
// short-circuits the chain — remaining hooks are not called.
//
// The registry is empty by default. Built-in optional hooks (rate limiter,
// loop detector, session budget, audit webhook, dry-run mode) will register
// here when enabled. Users configure which hooks are active via the dashboard
// or config — they never write hook code directly.
//
// NOTE: runPreForwardHooks is async to support hooks that need I/O. The
// proxy calls it via .then().catch() from within the synchronous line parser
// callback — this works because MCP is request/response (the agent waits
// for a reply before sending the next message), so there's no ordering risk.
// ---------------------------------------------------------------------------

export interface PreForwardContext {
  toolName: string;
  toolArgs: Record<string, unknown>;
  sessionId: string | null;
  serverId: string;
  agentName: string | null;
}

export type PreForwardHookResult =
  | { proceed: true }
  | { proceed: false; reason: string };

export type PreForwardHook = (
  ctx: PreForwardContext,
) => PreForwardHookResult | Promise<PreForwardHookResult>;

// Internal registry — hooks are added via registerPreForwardHook()
const hookRegistry: PreForwardHook[] = [];

/**
 * Register a hook to run before every forwarded tool call.
 * Hooks run in the order they are registered.
 */
export function registerPreForwardHook(hook: PreForwardHook): void {
  hookRegistry.push(hook);
}

/**
 * Remove all registered hooks. Used by tests and by loadHooks() to prevent
 * double-registration if called more than once.
 */
export function clearHooks(): void {
  hookRegistry.length = 0;
}

/**
 * Run all registered hooks in order.
 * Returns { proceed: false, reason } immediately if any hook blocks.
 * Returns { proceed: true } if all hooks pass (or none are registered).
 */
export async function runPreForwardHooks(
  ctx: PreForwardContext,
): Promise<PreForwardHookResult> {
  for (const hook of hookRegistry) {
    const result = await hook(ctx);
    if (!result.proceed) return result;
  }
  return { proceed: true };
}
