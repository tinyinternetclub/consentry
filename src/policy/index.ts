import nodePath from 'path';
import os from 'os';
import { getDb } from '../db/index.js';
import type { Policy, PolicyResult, PolicyEvaluation, AnnotatedArgument, Decision } from './types.js';
import { DEFAULT_POLICY } from './types.js';
import type { RiskType } from '../annotations/index.js';
import { deriveLayeredRiskClassification } from '../risk-model/index.js';

// Resolves ~ to the actual home directory
function expandPath(p: string): string {
  if (p.startsWith('~/')) return nodePath.join(os.homedir(), p.slice(2));
  return p;
}

// Reduces boilerplate — every evaluation returns one of these
function makeResult(
  decision: Decision,
  reason: string,
  ruleTriggered: string,
  riskCategory: string,
  riskLevel: 'low' | 'medium' | 'high',
): PolicyResult {
  return { decision, reason, ruleTriggered, riskCategory, riskLevel };
}

// Machine-readable rule names written to decision_events
const RULES = {
  RESTRICTED_PATH:       'filesystem_restricted_path',
  HIDDEN_FILE:           'filesystem_hidden_file',
  OUTSIDE_PROJECT:       'filesystem_outside_project',
  FILESYSTEM_CONSENT:    'filesystem_require_consent',
  FILESYSTEM_SEARCH_CONSENT: 'filesystem_search_require_consent',
  NETWORK_DISABLED:      'network_disabled',
  DOMAIN_NOT_ALLOWED:    'network_domain_not_allowed',
  DOMAIN_ALLOWED:        'network_domain_allowed',
  SHELL_DISABLED:        'shell_disabled',
  COMMAND_BLOCKED:       'shell_command_blocked',
  SHELL_CONSENT:         'shell_require_consent',
  CRON_BLOCKED:          'persistence_cron_blocked',
  PERSISTENCE_CONSENT:   'persistence_require_consent',
  UNKNOWN_BLOCK:         'unknown_argument_blocked',
  UNKNOWN_CONSENT:       'unknown_argument_flagged',
  UNKNOWN_ALLOW:         'unknown_argument_allowed',
} as const;

// Save a custom policy to the database, replacing any existing one.
export function savePolicy(policy: Policy): void {
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO policies (id, preset, policy_json, created_at)
    VALUES ('custom', NULL, ?, datetime('now'))
  `).run(JSON.stringify(policy));
  db.save();
}

// Delete the custom policy, reverting to the default.
export function resetPolicy(): void {
  const db = getDb();
  db.prepare(`DELETE FROM policies WHERE id = 'custom'`).run();
  db.save();
}

// Load the active policy from the database.
// Falls back to the default balanced policy if none is configured.
export function loadPolicy(): Policy {
  try {
    const db = getDb();
    const row = db
      .prepare('SELECT policy_json FROM policies ORDER BY created_at DESC LIMIT 1')
      .get() as { policy_json: string } | undefined;

    if (row) return JSON.parse(row.policy_json) as Policy;
  } catch {
    // Fail closed: if we can't load policy, use default
  }
  return DEFAULT_POLICY;
}

// Load annotations for a specific tool from the database.
export function loadAnnotations(serverId: string, toolName: string): AnnotatedArgument[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT argument_name as argName, risk_type as riskType, confidence
       FROM tool_annotations
       WHERE rowid IN (
         SELECT MAX(rowid)
         FROM tool_annotations
         WHERE server_id = ? AND tool_name = ?
         GROUP BY argument_name
       )`,
    )
    .all(serverId, toolName) as unknown as AnnotatedArgument[];
}

function deriveToolLevelFallbackResult(params: {
  serverId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
}): PolicyResult | null {
  const classification = deriveLayeredRiskClassification({
    serverId: params.serverId,
    toolName: params.toolName,
    toolArgs: params.toolArgs,
    riskCategory: "unknown",
  });

  if (classification.toolDomain !== "filesystem") return null;

  if (classification.operationType === "search" && classification.targetType === "query") {
    return makeResult(
      "require_consent",
      "Searching local content requires your approval",
      RULES.FILESYSTEM_SEARCH_CONSENT,
      "filesystem_path",
      "medium",
    );
  }

  return makeResult(
    "require_consent",
    "Accessing local content requires your approval",
    RULES.FILESYSTEM_CONSENT,
    "filesystem_path",
    "medium",
  );
}

// Core policy decision for a single annotated argument.
export function evaluateArgument(
  riskType: RiskType,
  argValue: unknown,
  policy: Policy,
): PolicyResult {
  const arg = String(argValue ?? '');

  if (riskType === 'filesystem_path') {
    const filePath = expandPath(arg);

    const isRestricted = policy.filesystem.restricted_paths.some((r) =>
      filePath.startsWith(expandPath(r)),
    );
    if (isRestricted) {
      return makeResult('block', 'This path is in a restricted location', RULES.RESTRICTED_PATH, riskType, 'high');
    }

    const basename = nodePath.basename(filePath);
    if (policy.filesystem.block_hidden && basename.startsWith('.')) {
      return makeResult('block', 'Hidden files cannot be accessed', RULES.HIDDEN_FILE, riskType, 'high');
    }

    if (policy.filesystem.mode === 'project_only' && !filePath.startsWith(process.cwd())) {
      return makeResult('require_consent', 'This file is outside your project folder', RULES.OUTSIDE_PROJECT, riskType, 'medium');
    }

    return makeResult('require_consent', 'File access requires your approval', RULES.FILESYSTEM_CONSENT, riskType, 'medium');
  }

  if (riskType === 'network_target') {
    if (!policy.network.enabled) {
      return makeResult('block', 'Outbound network access is turned off by your policy', RULES.NETWORK_DISABLED, riskType, 'high');
    }

    const domain = arg.toLowerCase();
    if (policy.network.allowed_domains.includes(domain)) {
      return makeResult('allow', 'Domain is on your allowed list', RULES.DOMAIN_ALLOWED, riskType, 'low');
    }

    return makeResult('block', 'This domain is not on your allowed list', RULES.DOMAIN_NOT_ALLOWED, riskType, 'high');
  }

  if (riskType === 'shell_command') {
    if (!policy.shell.enabled) {
      return makeResult('block', 'Running shell commands is turned off by your policy', RULES.SHELL_DISABLED, riskType, 'high');
    }

    const cmd = arg.toLowerCase();
    if (policy.shell.blocked_commands.some((blocked) => cmd.startsWith(blocked.toLowerCase()))) {
      return makeResult('block', 'This command is blocked by your policy', RULES.COMMAND_BLOCKED, riskType, 'high');
    }

    return makeResult('require_consent', 'Running this command requires your approval', RULES.SHELL_CONSENT, riskType, 'high');
  }

  if (riskType === 'persistence_schedule') {
    if (policy.persistence.block_cron) {
      return makeResult('block', 'Scheduled task creation is turned off by your policy', RULES.CRON_BLOCKED, riskType, 'high');
    }
    return makeResult('require_consent', 'Creating a scheduled task requires your approval', RULES.PERSISTENCE_CONSENT, riskType, 'high');
  }

  // unknown risk type — behavior determined by policy preset
  const behavior = policy.unknown_arguments.behavior;
  if (behavior === 'block') {
    return makeResult('block', 'This action was blocked by your policy', RULES.UNKNOWN_BLOCK, riskType, 'high');
  }
  if (behavior === 'flag') {
    return makeResult('require_consent', 'This action needs your review', RULES.UNKNOWN_CONSENT, riskType, 'medium');
  }
  return makeResult('allow', 'This action was allowed by your policy', RULES.UNKNOWN_ALLOW, riskType, 'low');
}

// Returns true if every possible value for this risk type leads to a hard block.
// Used to filter out tools from tools/list that can never be called successfully.
function isRiskTypeAlwaysBlocked(riskType: RiskType, policy: Policy): boolean {
  switch (riskType) {
    case 'network_target':
      return !policy.network.enabled;
    case 'shell_command':
      return !policy.shell.enabled;
    case 'persistence_schedule':
      return policy.persistence.block_cron;
    default:
      // filesystem_path and unknown depend on the actual value — can't pre-determine
      return false;
  }
}

// Removes tools from a tools/list response that policy would always hard-block.
// Called synchronously after annotation storage so annotations are guaranteed fresh.
export function filterBlockedTools<T extends { name: string }>(
  serverId: string,
  tools: T[],
): T[] {
  const policy = loadPolicy();
  return tools.filter((tool) => {
    const annotations = loadAnnotations(serverId, tool.name);
    return !annotations.some((a) =>
      isRiskTypeAlwaysBlocked(a.riskType as RiskType, policy),
    );
  });
}

// Main entry point called by the proxy on every tools/call request.
// Evaluates all annotated arguments and returns the strictest decision plus all rules evaluated.
export function evaluateToolCall(
  serverId: string,
  toolName: string,
  toolArgs: Record<string, unknown>,
  policy?: Policy,
): PolicyEvaluation {
  const activePolicy = policy ?? loadPolicy();

  let annotations: AnnotatedArgument[];
  try {
    annotations = loadAnnotations(serverId, toolName);
  } catch {
    const r = makeResult('require_consent', 'Failed to load tool annotations', 'annotation_load_failure', 'unknown', 'high');
    return { ...r, allRules: [r] };
  }

  // No annotations yet — tools/list may not have arrived. Ask for consent rather than hard-blocking.
  if (annotations.length === 0) {
    const r = makeResult('require_consent', 'No annotations found for this tool yet', 'no_annotations', 'unknown', 'medium');
    return { ...r, allRules: [r] };
  }

  // Only evaluate arguments that are actually present in the call —
  // optional args that weren't passed have no value and therefore no risk.
  const presentAnnotations = annotations.filter((a) => a.argName !== '__no_args__' && a.argName in toolArgs);

  if (presentAnnotations.length === 0) {
    const r = makeResult('allow', 'None of this tool\'s inputs match any known risk patterns — allowed automatically', 'policy_allow', 'none', 'low');
    return { ...r, allRules: [r] };
  }

  const hasKnownPresentAnnotations = presentAnnotations.some((annotation) => annotation.riskType !== "unknown");
  if (!hasKnownPresentAnnotations) {
    const fallback = deriveToolLevelFallbackResult({
      serverId,
      toolName,
      toolArgs,
    });
    if (fallback) {
      return { ...fallback, allRules: [fallback] };
    }
  }

  const results = presentAnnotations.map((a) =>
    evaluateArgument(a.riskType as RiskType, toolArgs[a.argName], activePolicy),
  );

  // Strictest result: block > require_consent > allow
  const strictest = (
    results.find((r) => r.decision === 'block') ??
    results.find((r) => r.decision === 'require_consent') ??
    makeResult('allow', 'All arguments evaluated and permitted by policy', 'policy_allow', 'none', 'low')
  );

  return { ...strictest, allRules: results };
}
