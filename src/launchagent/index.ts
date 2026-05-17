/**
 * Shared LaunchAgent utilities for macOS auto-start functionality.
 * Used by both the API endpoints and CLI commands.
 */

import fs from "fs";
import os from "os";
import path from "path";
import { execSync } from "child_process";

export const LAUNCH_AGENT_PATH = path.join(
  os.homedir(),
  "Library",
  "LaunchAgents",
  "com.consentry.daemon.plist",
);

/**
 * Generate the LaunchAgent plist content.
 * Runs `consentry serve` which starts both the API and daemon.
 */
const ALLOWED_BIN_PREFIXES = ['/usr/local/bin/', '/opt/homebrew/bin/', '/usr/bin/'];

function resolveConsentryBin(): string {
  try {
    const resolved = execSync("which consentry", { encoding: "utf8" }).trim();
    if (ALLOWED_BIN_PREFIXES.some(p => resolved.startsWith(p))) return resolved;
  } catch { /* fall through */ }
  return 'consentry';
}

export function launchAgentPlist(): string {
  const bin = resolveConsentryBin();
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.consentry.daemon</string>
  <key>ProgramArguments</key>
  <array>
    <string>${bin}</string>
    <string>serve</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <false/>
  <key>StandardOutPath</key>
  <string>${path.join(os.homedir(), ".consentry", "daemon.log")}</string>
  <key>StandardErrorPath</key>
  <string>${path.join(os.homedir(), ".consentry", "daemon.err")}</string>
</dict>
</plist>
`;
}

/**
 * Check if the LaunchAgent is installed.
 */
export function isLaunchAgentInstalled(): boolean {
  return fs.existsSync(LAUNCH_AGENT_PATH);
}

/**
 * Install the LaunchAgent plist.
 * Creates the LaunchAgents directory if it doesn't exist.
 */
export function installLaunchAgent(): { installed: boolean; wasAlreadyInstalled: boolean } {
  if (isLaunchAgentInstalled()) {
    return { installed: true, wasAlreadyInstalled: true };
  }

  const dir = path.dirname(LAUNCH_AGENT_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(LAUNCH_AGENT_PATH, launchAgentPlist(), "utf8");
  return { installed: true, wasAlreadyInstalled: false };
}

/**
 * Uninstall the LaunchAgent plist.
 */
export function uninstallLaunchAgent(): { installed: boolean; wasAlreadyInstalled: boolean } {
  if (!isLaunchAgentInstalled()) {
    return { installed: false, wasAlreadyInstalled: false };
  }

  fs.unlinkSync(LAUNCH_AGENT_PATH);
  return { installed: false, wasAlreadyInstalled: true };
}

/**
 * Print the manual launchctl load command for the user.
 */
export function printLaunchAgentLoadInstructions(): void {
  console.log(`To start Consentry immediately without logging out, run:`);
  console.log(`  launchctl load ~/Library/LaunchAgents/com.consentry.daemon.plist`);
}

/**
 * Check if the current platform is macOS.
 */
export function isMacOS(): boolean {
  return process.platform === "darwin";
}
