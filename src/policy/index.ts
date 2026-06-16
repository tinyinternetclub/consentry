import nodePath from 'path';
import os from 'os';
import { getDb } from '../db/index.js';
import type { Policy, PolicyResult, PolicyEvaluation, AnnotatedArgument, Decision } from './types.js';
import { DEFAULT_POLICY } from './types.js';
import type { RiskType } from '../annotations/index.js';
import {
  deriveLayeredRiskClassification,
  type LayeredRiskClassification,
} from '../risk-model/index.js';

function expandPath(p: string): string {
  if (p.startsWith('~/')) return nodePath.resolve(os.homedir(), p.slice(2));
  return nodePath.resolve(p);
}

function makeResult(
  decision: Decision,
  reason: string,
  ruleTriggered: string,
  riskCategory: string,
  riskLevel: 'low' | 'medium' | 'high',
): PolicyResult {
  return { decision, reason, ruleTriggered, riskCategory, riskLevel };
}

const RULES = {
  RESTRICTED_PATH: 'filesystem_restricted_path',
  HIDDEN_FILE: 'filesystem_hidden_file',
  OUTSIDE_PROJECT: 'filesystem_outside_project',
  FILESYSTEM_READ_ALLOW: 'filesystem_read_allowed',
  FILESYSTEM_CONSENT: 'filesystem_require_consent',
  FILESYSTEM_SEARCH_ALLOW: 'filesystem_search_allowed',
  FILESYSTEM_SEARCH_CONSENT: 'filesystem_search_require_consent',
  NETWORK_DISABLED: 'network_disabled',
  NETWORK_ALLOW_ALL: 'network_allow_all',
  DOMAIN_NOT_ALLOWED: 'network_domain_not_allowed',
  DOMAIN_ALLOWED: 'network_domain_allowed',
  REMOTE_READ_ALLOW: 'remote_read_allowed',
  REMOTE_MUTATION_CONSENT: 'remote_mutation_require_consent',
  SHELL_DISABLED: 'shell_disabled',
  COMMAND_BLOCKED: 'shell_command_blocked',
  PUBLISH_BLOCKED: 'dangerous_publish_blocked',
  CLOUD_CLI_BLOCKED: 'dangerous_cloud_cli_blocked',
  SHELL_CONSENT: 'shell_require_consent',
  CRON_BLOCKED: 'persistence_cron_blocked',
  LAUNCH_AGENT_BLOCKED: 'persistence_launch_agent_blocked',
  PERSISTENCE_CONSENT: 'persistence_require_consent',
  FAILURE_BLOCKED: 'evaluation_failure_blocked',
  FAILURE_ALLOWED: 'evaluation_failure_allowed',
  SANDBOXED_ALLOW: 'sandboxed_tool_allowed',
  UNKNOWN_BLOCK: 'unknown_argument_blocked',
  UNKNOWN_CONSENT: 'unknown_argument_flagged',
  UNKNOWN_ALLOW: 'unknown_argument_allowed',
} as const;

type DangerousCommandType = 'publish' | 'cloud_delete' | 'launch_agent' | null;

export function savePolicy(policy: Policy): void {
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO policies (id, preset, policy_json, created_at)
    VALUES ('custom', NULL, ?, datetime('now'))
  `).run(JSON.stringify(policy));
  db.save();
}

export function resetPolicy(): void {
  const db = getDb();
  db.prepare(`DELETE FROM policies WHERE id = 'custom'`).run();
  db.save();
}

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

function failureResult(policy: Policy, reason: string): PolicyResult {
  if (policy.failure_behavior === 'fail_open') {
    return makeResult('allow', reason, RULES.FAILURE_ALLOWED, 'unknown', 'medium');
  }
  return makeResult('block', reason, RULES.FAILURE_BLOCKED, 'unknown', 'high');
}

function findAnnotatedStringArg(
  toolArgs: Record<string, unknown>,
  annotations: AnnotatedArgument[],
  riskType: RiskType,
): string | null {
  for (const annotation of annotations) {
    if (annotation.riskType !== riskType) continue;
    const value = toolArgs[annotation.argName];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

function isPathRestricted(filePath: string, policy: Policy): boolean {
  return policy.filesystem.restricted_paths.some((restrictedPath) =>
    filePath.startsWith(expandPath(restrictedPath)),
  );
}

function isHiddenPath(filePath: string): boolean {
  return nodePath.basename(filePath).startsWith('.');
}

function normalizeCommand(command: string): string {
  return command.toLowerCase().trim().replace(/\s+/g, ' ');
}

function normalizeNetworkTarget(argValue: unknown): string {
  const rawValue = String(argValue ?? '').trim().toLowerCase();
  if (!rawValue) return '';

  const candidates = rawValue.includes('://')
    ? [rawValue]
    : rawValue.startsWith('//')
      ? [`https:${rawValue}`]
      : rawValue.includes('/')
        ? [`https://${rawValue}`]
        : [];

  for (const candidate of candidates) {
    try {
      return new URL(candidate).hostname.toLowerCase();
    } catch {
      // Fall back to the raw value when URL parsing fails.
    }
  }

  return rawValue.replace(/:\d+$/, '');
}

export function detectDangerousCommand(command: string): DangerousCommandType {
  const normalized = normalizeCommand(command);

  const publishPatterns = [
    /^npm publish(?:\s|$)/,
    /^pnpm publish(?:\s|$)/,
    /^yarn npm publish(?:\s|$)/,
    /^yarn publish(?:\s|$)/,
    /^bun publish(?:\s|$)/,
  ];
  if (publishPatterns.some((pattern) => pattern.test(normalized))) {
    return 'publish';
  }

  const cloudDeletePatterns = [
    /^aws s3 rm(?:\s|$).*--recursive\b/,
    /^aws s3api delete-bucket(?:\s|$)/,
    /^aws cloudformation delete-stack(?:\s|$)/,
    /^gcloud projects delete(?:\s|$)/,
    /^gcloud storage rm(?:\s|$).*--recursive\b/,
    /^gcloud sql instances delete(?:\s|$)/,
    /^az group delete(?:\s|$)/,
    /^az storage blob delete-batch(?:\s|$)/,
    /^az acr repository delete(?:\s|$)/,
    /^az keyvault purge(?:\s|$)/,
  ];
  if (cloudDeletePatterns.some((pattern) => pattern.test(normalized))) {
    return 'cloud_delete';
  }

  const launchAgentPatterns = [
    /\blaunchctl\s+(load|bootstrap|enable|kickstart)\b/,
    /\bcrontab\b/,
    /\/launchagents\//,
    /\.plist\b/,
  ];
  if (launchAgentPatterns.some((pattern) => pattern.test(normalized))) {
    return 'launch_agent';
  }

  return null;
}

function evaluateNetworkTargetArgument(argValue: unknown, policy: Policy): PolicyResult {
  if (!policy.network.enabled) {
    return makeResult('block', 'Outbound network access is turned off by your policy', RULES.NETWORK_DISABLED, 'network_target', 'high');
  }

  if (policy.network.allowed_domains.length === 0) {
    return makeResult('allow', 'Outbound network access is enabled for all domains', RULES.NETWORK_ALLOW_ALL, 'network_target', 'low');
  }

  const domain = normalizeNetworkTarget(argValue);
  const allowedDomains = policy.network.allowed_domains.map((entry) => normalizeNetworkTarget(entry));
  if (allowedDomains.includes(domain)) {
    return makeResult('allow', 'Domain is on your allowed list', RULES.DOMAIN_ALLOWED, 'network_target', 'low');
  }

  return makeResult('block', 'This domain is not on your allowed list', RULES.DOMAIN_NOT_ALLOWED, 'network_target', 'high');
}

function evaluateShellCommand(command: string | null, policy: Policy): PolicyResult {
  if (!policy.shell.enabled) {
    return makeResult('block', 'Running shell commands is turned off by your policy', RULES.SHELL_DISABLED, 'shell_command', 'high');
  }

  const normalized = normalizeCommand(command ?? '');
  const dangerousType = normalized ? detectDangerousCommand(normalized) : null;

  if (dangerousType === 'publish' && policy.dangerous_operations.block_publish) {
    return makeResult('block', 'Publishing packages is blocked by your policy', RULES.PUBLISH_BLOCKED, 'shell_command', 'high');
  }
  if (dangerousType === 'cloud_delete' && policy.dangerous_operations.block_cloud_cli) {
    return makeResult('block', 'Destructive cloud CLI commands are blocked by your policy', RULES.CLOUD_CLI_BLOCKED, 'shell_command', 'high');
  }
  if (dangerousType === 'launch_agent' && policy.persistence.block_launch_agents) {
    return makeResult('block', 'Launch-agent style persistence is blocked by your policy', RULES.LAUNCH_AGENT_BLOCKED, 'persistence_schedule', 'high');
  }

  if (policy.shell.blocked_commands.some((blocked) => normalized.startsWith(blocked.toLowerCase()))) {
    return makeResult('block', 'This command is blocked by your policy', RULES.COMMAND_BLOCKED, 'shell_command', 'high');
  }

  return makeResult('require_consent', 'Running this command requires your approval', RULES.SHELL_CONSENT, 'shell_command', 'high');
}

function evaluateFilesystemAction(
  classification: LayeredRiskClassification,
  toolArgs: Record<string, unknown>,
  annotations: AnnotatedArgument[],
  policy: Policy,
): PolicyResult {
  const pathArg = classification.targetType === 'path'
    ? findAnnotatedStringArg(toolArgs, annotations, 'filesystem_path')
    : null;

  if (pathArg) {
    const filePath = expandPath(pathArg);
    if (isPathRestricted(filePath, policy)) {
      return makeResult('block', 'This path is in a restricted location', RULES.RESTRICTED_PATH, 'filesystem_path', 'high');
    }
    if (policy.filesystem.block_hidden && isHiddenPath(filePath)) {
      return makeResult('block', 'Hidden files cannot be accessed', RULES.HIDDEN_FILE, 'filesystem_path', 'high');
    }
  }

  const isReadOnlyAction = classification.operationType === 'read' || classification.operationType === 'search';
  if (isReadOnlyAction) {
    if (classification.operationType === 'search' && classification.targetType === 'query') {
      return makeResult(
        'require_consent',
        'Searching local content requires your approval',
        RULES.FILESYSTEM_SEARCH_CONSENT,
        'filesystem_path',
        'medium',
      );
    }
    if (classification.targetScope === 'outside_project') {
      if (policy.filesystem.mode === 'unrestricted') {
        if (classification.operationType === 'search') {
          return makeResult('allow', 'Searching files outside your project is allowed by your policy', RULES.FILESYSTEM_SEARCH_ALLOW, 'filesystem_path', 'low');
        }
        return makeResult('allow', 'Reading files outside your project is allowed by your policy', RULES.FILESYSTEM_READ_ALLOW, 'filesystem_path', 'low');
      }
      return makeResult('require_consent', 'This file is outside your project folder', RULES.OUTSIDE_PROJECT, 'filesystem_path', 'medium');
    }
    if (classification.operationType === 'search') {
      return makeResult('allow', 'Searching project-local content is allowed automatically', RULES.FILESYSTEM_SEARCH_ALLOW, 'filesystem_path', 'low');
    }
    return makeResult('allow', 'Reading project-local files is allowed automatically', RULES.FILESYSTEM_READ_ALLOW, 'filesystem_path', 'low');
  }

  return makeResult('require_consent', 'Modifying local files requires your approval', RULES.FILESYSTEM_CONSENT, 'filesystem_path', 'medium');
}

function evaluateRemoteServiceAction(
  classification: LayeredRiskClassification,
  toolArgs: Record<string, unknown>,
  annotations: AnnotatedArgument[],
  policy: Policy,
): PolicyResult {
  const networkTarget = findAnnotatedStringArg(toolArgs, annotations, 'network_target');
  if (classification.targetType === 'url' && networkTarget) {
    return evaluateNetworkTargetArgument(networkTarget, policy);
  }

  if (classification.operationType === 'read' || classification.operationType === 'search') {
    return makeResult('allow', 'Read-only remote service actions are allowed automatically', RULES.REMOTE_READ_ALLOW, 'network_target', 'low');
  }

  if (
    classification.operationType === 'write' ||
    classification.operationType === 'delete' ||
    classification.operationType === 'send' ||
    classification.operationType === 'execute'
  ) {
    return makeResult('require_consent', 'Remote service mutations require your approval', RULES.REMOTE_MUTATION_CONSENT, 'network_target', 'medium');
  }

  return makeResult('require_consent', 'This remote service action needs your review', RULES.REMOTE_MUTATION_CONSENT, 'network_target', 'medium');
}

function evaluatePersistenceAction(
  classification: LayeredRiskClassification,
  toolArgs: Record<string, unknown>,
  policy: Policy,
): PolicyResult {
  const serializedArgs = JSON.stringify(toolArgs).toLowerCase();
  const isLaunchAgentStyle =
    classification.targetType === 'command' ||
    serializedArgs.includes('launchagent') ||
    serializedArgs.includes('launchctl') ||
    serializedArgs.includes('.plist');

  if (isLaunchAgentStyle && policy.persistence.block_launch_agents) {
    return makeResult('block', 'Launch-agent style persistence is blocked by your policy', RULES.LAUNCH_AGENT_BLOCKED, 'persistence_schedule', 'high');
  }
  if (policy.persistence.block_cron) {
    return makeResult('block', 'Scheduled task creation is turned off by your policy', RULES.CRON_BLOCKED, 'persistence_schedule', 'high');
  }
  return makeResult('require_consent', 'Creating a scheduled task requires your approval', RULES.PERSISTENCE_CONSENT, 'persistence_schedule', 'high');
}

function evaluateUnknownAction(policy: Policy): PolicyResult {
  const behavior = policy.unknown_arguments.behavior;
  if (behavior === 'block') {
    return makeResult('block', 'This action was blocked by your policy', RULES.UNKNOWN_BLOCK, 'unknown', 'high');
  }
  if (behavior === 'flag') {
    return makeResult('require_consent', 'This action needs your review', RULES.UNKNOWN_CONSENT, 'unknown', 'medium');
  }
  return makeResult('allow', 'This action was allowed by your policy', RULES.UNKNOWN_ALLOW, 'unknown', 'low');
}

function evaluateClassification(
  classification: LayeredRiskClassification,
  toolArgs: Record<string, unknown>,
  annotations: AnnotatedArgument[],
  policy: Policy,
): PolicyResult {
  // A tool the catalog/AI affirmatively classified as `none` is sandboxed and
  // has no filesystem/network/shell/persistence side effects. Auto-allow it
  // before the toolDomain switch — `none` maps toolDomain to "unknown", so
  // without this it would fall through to evaluateUnknownAction and be blocked
  // exactly like a never-classified tool.
  if (classification.resolvedRiskType === 'none') {
    return makeResult('allow', 'This action runs in a sandbox with no system access', RULES.SANDBOXED_ALLOW, 'none', 'low');
  }
  if (classification.toolDomain === 'filesystem') {
    return evaluateFilesystemAction(classification, toolArgs, annotations, policy);
  }
  if (classification.toolDomain === 'network') {
    return evaluateRemoteServiceAction(classification, toolArgs, annotations, policy);
  }
  if (classification.toolDomain === 'shell') {
    const command = findAnnotatedStringArg(toolArgs, annotations, 'shell_command');
    return evaluateShellCommand(command, policy);
  }
  if (classification.toolDomain === 'persistence') {
    return evaluatePersistenceAction(classification, toolArgs, policy);
  }
  return evaluateUnknownAction(policy);
}

export function evaluateArgument(
  riskType: RiskType,
  argValue: unknown,
  policy: Policy,
): PolicyResult {
  if (riskType === 'network_target') {
    return evaluateNetworkTargetArgument(argValue, policy);
  }
  if (riskType === 'shell_command') {
    return evaluateShellCommand(String(argValue ?? ''), policy);
  }
  if (riskType === 'persistence_schedule') {
    return evaluatePersistenceAction(
      {
        resolvedRiskType: 'persistence_schedule',
        toolDomain: 'persistence',
        operationType: 'execute',
        targetType: 'schedule',
        targetScope: 'unknown',
        classificationConfidence: 'medium',
        riskSubtype: null,
        subtypeConfidence: null,
      },
      { schedule: argValue },
      policy,
    );
  }
  if (riskType === 'filesystem_path') {
    return evaluateFilesystemAction(
      {
        resolvedRiskType: 'filesystem_path',
        toolDomain: 'filesystem',
        operationType: 'write',
        targetType: 'path',
        targetScope: 'unknown',
        classificationConfidence: 'medium',
        riskSubtype: null,
        subtypeConfidence: null,
      },
      { path: argValue },
      [{ argName: 'path', argValue, riskType: 'filesystem_path', confidence: 'high' }],
      policy,
    );
  }
  return evaluateUnknownAction(policy);
}

function isRiskTypeAlwaysBlocked(riskType: RiskType, policy: Policy): boolean {
  switch (riskType) {
    case 'shell_command':
      return !policy.shell.enabled;
    case 'persistence_schedule':
      return policy.persistence.block_cron;
    default:
      return false;
  }
}

export function filterBlockedTools<T extends { name: string }>(
  serverId: string,
  tools: T[],
): T[] {
  const policy = loadPolicy();
  return tools.filter((tool) => {
    const annotations = loadAnnotations(serverId, tool.name);
    return !annotations.some((annotation) =>
      isRiskTypeAlwaysBlocked(annotation.riskType as RiskType, policy),
    );
  });
}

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
    const result = failureResult(activePolicy, 'Failed to load tool annotations');
    return { ...result, allRules: [result] };
  }

  let classification: LayeredRiskClassification;
  try {
    classification = deriveLayeredRiskClassification({
      serverId,
      toolName,
      toolArgs,
      riskCategory: 'unknown',
    });
  } catch {
    const result = failureResult(activePolicy, 'Failed to classify this action safely');
    return { ...result, allRules: [result] };
  }

  if (annotations.length === 0 && classification.toolDomain === 'unknown') {
    const result = failureResult(activePolicy, 'No annotations or fallback classification were available for this tool');
    return { ...result, allRules: [result] };
  }

  const result = evaluateClassification(classification, toolArgs, annotations, activePolicy);
  return { ...result, allRules: [result] };
}
