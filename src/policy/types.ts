// The full policy object — stored as JSON in the policies table.
// Matches the schema defined in spec section 3.2.
import { RiskType } from "../annotations/index";

export interface Policy {
  policy_id: string;
  filesystem: {
    mode: "project_only" | "unrestricted";
    restricted_paths: string[];
    block_hidden: boolean;
  };
  network: {
    enabled: boolean;
    allowed_domains: string[];
  };
  shell: {
    enabled: boolean;
    blocked_commands: string[];
  };
  dangerous_operations: {
    block_publish: boolean;
    block_cloud_cli: boolean;
  };
  persistence: {
    block_cron: boolean;
    block_launch_agents: boolean;
  };
  unknown_arguments: {
    behavior: "block" | "flag" | "allow";
  };
  failure_behavior: "fail_closed" | "fail_open";
  verbosity_mode: "minimal" | "standard" | "detailed";
}

// What the policy engine returns for every tool call evaluation.
export type Decision = "allow" | "block" | "require_consent";

export interface PolicyResult {
  decision: Decision;
  reason: string; // human-readable explanation
  ruleTriggered: string; // machine-readable rule name for logging
  riskCategory: string;
  riskLevel: "low" | "medium" | "high";
}

export interface PolicyDecisionDetails {
  control:
    | "file_access"
    | "network_access"
    | "shell_access"
    | "scheduled_tasks"
    | "unclassified_actions"
    | "policy";
  reasonCode: string;
  reasonText: string;
}

// Returned by evaluateToolCall — wraps PolicyResult with the full set of rules
// that were evaluated (one per annotated argument). The base PolicyResult fields
// reflect the strictest result; allRules contains every result including lower-severity ones.
export interface PolicyEvaluation extends PolicyResult {
  allRules: PolicyResult[];
}

// What the policy engine receives per annotated argument.
export interface AnnotatedArgument {
  argName: string;
  argValue: unknown;
  riskType: string;
  confidence: string;
}

// Default balanced policy — used when no policy is configured.
export const DEFAULT_POLICY: Policy = {
  policy_id: "default",
  filesystem: {
    mode: "project_only",
    restricted_paths: ["~/.ssh", "~/.aws", "~/.gnupg"],
    block_hidden: true,
  },
  network: {
    enabled: false,
    allowed_domains: [],
  },
  shell: {
    enabled: true,
    blocked_commands: ["git push", "rm -rf /"],
  },
  dangerous_operations: {
    block_publish: true,
    block_cloud_cli: true,
  },
  persistence: {
    block_cron: true,
    block_launch_agents: true,
  },
  unknown_arguments: {
    behavior: "flag",
  },
  failure_behavior: "fail_closed",
  verbosity_mode: "standard",
};
