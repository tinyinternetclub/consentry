// ---------------------------------------------------------------------------
// Dry-run hook — logs every tool call that would be forwarded, then blocks it.
// No tool calls reach the MCP server while this hook is active.
//
// Useful for verifying that policy rules, consent flow, and intent gates are
// behaving correctly without any real side effects. Enable it in
// ~/.consentry/config.json while testing, then disable when done.
// ---------------------------------------------------------------------------

import type { PreForwardHook } from "./index.js";

export function createDryRunHook(): PreForwardHook {
  return ({ toolName, toolArgs }) => {
    process.stderr.write(
      `[consentry] DRY RUN — would forward: ${toolName}(${JSON.stringify(toolArgs)})\n`,
    );
    return {
      proceed: false,
      reason:
        "Dry-run mode is active — tool calls are logged but not forwarded. " +
        "Tell the user Consentry is running in dry-run mode.",
    };
  };
}
